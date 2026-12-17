import 'server-only';
import { prisma } from '@/lib/prisma';
import { getStorage } from '@/lib/storage';
import { storeVersion } from '@/lib/services/documents';
import { processVersion } from '@/lib/ingest/pipeline';
import { logActivity } from '@/lib/activity';
import { STANDARD_BY_NAME } from './standard';
import { DEMO_TITLE_PREFIX, DEMO_NOTE } from './helpers';
import { inbound } from './inbound';
import { outbound } from './outbound';

const APPS = [inbound, outbound];
const MIME = { md: 'text/markdown', zip: 'application/zip', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

async function demoProject() {
  const project = await prisma.project.findFirst({ where: { key: { equals: 'MDEW', mode: 'insensitive' } }, include: { applications: true } });
  if (!project) throw new Error('Project MDEW not found — run `npm run db:seed` first.');
  for (const a of APPS) if (!project.applications.some((x) => x.slug === a.slug)) throw new Error(`Application "${a.slug}" missing in MDEW — run the seed first.`);
  return project;
}

// Removes everything the demo loader creates. Verified (non-DEMO) objects are kept.
export async function removeDemoData(user, report = async () => {}) {
  const project = await demoProject();
  const docs = await prisma.document.findMany({ where: { projectId: project.id, title: { startsWith: DEMO_TITLE_PREFIX } }, select: { id: true, versions: { select: { storagePath: true } } } });
  const paths = docs.flatMap((d) => d.versions.map((v) => v.storagePath));
  if (paths.length) await getStorage().remove(paths);
  await prisma.document.deleteMany({ where: { id: { in: docs.map((d) => d.id) } } });
  await report(`Removed ${docs.length} demo documents`);
  const objects = await prisma.technicalObject.deleteMany({ where: { projectId: project.id, status: 'DEMO' } });
  await report(`Removed ${objects.count} demo technical objects (with their relationships)`);
  const appIds = project.applications.map((a) => a.id);
  const procs = await prisma.businessProcess.deleteMany({ where: { applicationId: { in: appIds }, status: 'DEMO' } });
  const fs = await prisma.functionalSpecification.deleteMany({ where: { applicationId: { in: appIds }, status: 'DEMO' } });
  const ts = await prisma.technicalSpecification.deleteMany({ where: { applicationId: { in: appIds }, status: 'DEMO' } });
  await report(`Removed ${procs.count} demo processes and ${fs.count + ts.count} demo specifications`);
  if (user) await logActivity(user, 'DELETE', 'Project', project.id, 'Removed MDEW demo dataset');
  return { project, removed: { documents: docs.length, objects: objects.count, processes: procs.count, specs: fs.count + ts.count } };
}

async function buildFile(doc) {
  const ext = doc.fileName.split('.').pop().toLowerCase();
  let buffer;
  if (doc.files) {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    for (const [p, content] of Object.entries(doc.files)) zip.file(p, content);
    buffer = await zip.generateAsync({ type: 'nodebuffer' });
  } else if (doc.sheets) {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    for (const [name, rows] of Object.entries(doc.sheets)) {
      const ws = wb.addWorksheet(name);
      rows.forEach((r) => ws.addRow(r));
      ws.getRow(1).font = { bold: true };
      ws.columns.forEach((c) => (c.width = 28));
    }
    buffer = Buffer.from(await wb.xlsx.writeBuffer());
  } else {
    buffer = Buffer.from(doc.content(), 'utf8');
  }
  return new File([buffer], doc.fileName, { type: MIME[ext] || 'application/octet-stream' });
}

async function createObject(project, def, appIds, user) {
  const existing = await prisma.technicalObject.findFirst({ where: { projectId: project.id, type: def.type, name: { equals: def.name, mode: 'insensitive' } } });
  const apps = { connect: appIds.map((id) => ({ id })) };
  const base = { description: def.description, packageName: def.packageName || null, metadata: def.metadata ?? undefined };
  const obj = existing
    ? await prisma.technicalObject.update({ where: { id: existing.id }, data: { ...base, applications: apps } })
    : await prisma.technicalObject.create({ data: { ...base, projectId: project.id, name: def.name, type: def.type, status: 'DEMO', createdById: user.id, applications: apps } });
  if (def.api) {
    const data = { httpMethod: 'GET', ...def.api };
    await prisma.aPI.upsert({ where: { objectId: obj.id }, update: data, create: { ...data, objectId: obj.id } });
  }
  if (def.table) {
    const t = await prisma.sAPTable.upsert({
      where: { objectId: obj.id },
      update: { ...def.table, tableName: def.name },
      create: { ...def.table, tableName: def.name, objectId: obj.id },
    });
    await prisma.tableField.deleteMany({ where: { tableId: t.id } });
    if (def.fields?.length) await prisma.tableField.createMany({ data: def.fields.map((fl, i) => ({ ...fl, position: i, tableId: t.id })) });
  }
  return obj;
}

// Loads the rich, clearly-labelled DEMO dataset for MDEW Inbound/Outbound.
// Idempotent: previous demo content is removed first.
export async function loadDemoData(user, report = async () => {}) {
  await report('Removing previous demo content…', 2);
  const { project } = await removeDemoData(null, report);
  const appBySlug = Object.fromEntries(project.applications.map((a) => [a.slug, a]));

  // 1. Technical objects (shared standard objects are linked to every app that uses them)
  const defs = new Map();
  for (const a of APPS) {
    for (const d of [...a.objects, ...a.uses.map((n) => STANDARD_BY_NAME[n])]) {
      const k = `${d.type}::${d.name}`;
      if (!defs.has(k)) defs.set(k, { def: d, apps: new Set() });
      defs.get(k).apps.add(appBySlug[a.slug].id);
    }
  }
  const idByName = {};
  let i = 0;
  for (const { def, apps } of defs.values()) {
    const o = await createObject(project, def, [...apps], user);
    idByName[def.name.toUpperCase()] = o.id;
    if (++i % 8 === 0) await report(`Created ${i}/${defs.size} technical objects`, 5 + (i / defs.size) * 30);
  }
  await report(`Created ${defs.size} technical objects (APIs, FMs, BAPIs, tables, UI5, classes)`, 35);
  const ids = (names = []) => names.map((n) => idByName[n.toUpperCase()]).filter(Boolean).map((id) => ({ id }));

  let stats = { objects: defs.size, processes: 0, steps: 0, documents: 0, indexed: 0, failed: 0, specs: 0 };
  const processByApp = {};

  // 2. Business processes with steps, flow connections and object links
  for (const a of APPS) {
    const app = appBySlug[a.slug];
    const { steps, connections, objects, ...fields } = a.process;
    const proc = await prisma.businessProcess.create({ data: { ...fields, applicationId: app.id, status: 'DEMO', technicalObjects: { connect: ids(objects) } } });
    processByApp[a.slug] = proc;
    const stepId = {};
    for (const [order, s] of steps.entries()) {
      const row = await prisma.processStep.create({
        data: {
          processId: proc.id,
          order,
          title: s.title,
          description: s.description || null,
          actor: s.actor || null,
          inputs: s.inputs || null,
          outputs: s.outputs || null,
          stepType: s.type,
          positionX: s.x,
          positionY: s.y,
          technicalObjects: { connect: ids(s.objects) },
        },
      });
      stepId[s.key] = row.id;
    }
    await prisma.processStepConnection.createMany({ data: connections.map(([from, to, label]) => ({ processId: proc.id, sourceStepId: stepId[from], targetStepId: stepId[to], label: label || null })) });
    stats.processes++;
    stats.steps += steps.length;
    await prisma.application.update({ where: { id: app.id }, data: { ...a.app, status: 'DEMO' } });
  }
  await report(`Created ${stats.processes} process flows with ${stats.steps} steps`, 40);

  // 3. Documents → Supabase Storage → extraction/chunking/indexing pipeline
  const allDocs = APPS.flatMap((a) => a.documents.map((d) => ({ ...d, app: a })));
  const docIdByKey = {};
  for (const [n, d] of allDocs.entries()) {
    const app = appBySlug[d.app.slug];
    const file = await buildFile(d);
    const document = await prisma.document.create({
      data: {
        projectId: project.id,
        applicationId: app.id,
        title: DEMO_TITLE_PREFIX + d.title,
        description: DEMO_NOTE,
        category: d.category,
        reviewStatus: 'IN_REVIEW',
        confidentiality: 'INTERNAL',
        uploadedById: user.id,
        processes: { connect: [{ id: processByApp[d.app.slug].id }] },
        technicalObjects: { connect: ids(d.linkTo) },
      },
    });
    const version = await storeVersion({ user, document, file, version: 1 });
    const res = await processVersion(version.id);
    stats.documents++;
    if (res.ok) stats.indexed++;
    else stats.failed++;
    if (d.specLink) docIdByKey[`${d.app.slug}:${d.specLink}`] = document.id;
    await report(`Indexed ${d.fileName}${res.ok ? ` (${res.chunks} chunks)` : ` — FAILED: ${res.error}`}`, 40 + ((n + 1) / allDocs.length) * 50);
  }

  // 4. Structured specifications (linked to their source documents)
  for (const a of APPS) {
    const app = appBySlug[a.slug];
    await prisma.functionalSpecification.create({ data: { ...a.functionalSpec, applicationId: app.id, processId: processByApp[a.slug].id, status: 'DEMO', documentId: docIdByKey[`${a.slug}:functional`] || null } });
    await prisma.technicalSpecification.create({ data: { ...a.technicalSpec, applicationId: app.id, status: 'DEMO', documentId: docIdByKey[`${a.slug}:technical`] || null } });
    stats.specs += 2;
  }

  await logActivity(user, 'IMPORT', 'Project', project.id, `Loaded MDEW demo dataset: ${stats.objects} objects, ${stats.documents} documents, ${stats.processes} processes`, stats);
  return {
    projectId: project.id,
    stats,
    summary: `Demo data loaded: ${stats.objects} objects, ${stats.processes} processes (${stats.steps} steps), ${stats.specs} specs, ${stats.indexed}/${stats.documents} documents indexed${stats.failed ? `, ${stats.failed} failed` : ''}.`,
  };
}
