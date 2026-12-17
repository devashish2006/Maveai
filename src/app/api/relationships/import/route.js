import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { importSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { assertProjectAccess } from '@/lib/access';

const API_TYPES = ['API', 'ODATA_SERVICE'];
const TABLE_TYPES = ['SAP_TABLE', 'SAP_STRUCTURE'];

// Bulk import of technical objects + relationships (JSON). Idempotent:
// objects are upserted by (project, type, name); relationships by (source, target, type).
export const POST = api(async (request) => {
  const user = await requireApiUser('relationship.import');
  const input = await parseBody(request, importSchema);
  const project = await prisma.project.findFirst({ where: { key: { equals: input.projectKey, mode: 'insensitive' } }, include: { applications: true } });
  if (!project) throw badRequest(`Unknown project key ${input.projectKey}`);
  await assertProjectAccess(user, project.id);
  const appBySlug = Object.fromEntries(project.applications.map((a) => [a.slug, a.id]));

  const stats = { objectsCreated: 0, objectsUpdated: 0, relationshipsCreated: 0, relationshipsSkipped: 0, errors: [] };
  const key = (type, name) => `${type}::${name.toUpperCase()}`;
  const idByKey = {};

  for (const o of input.objects) {
    try {
      const appIds = (o.applications || []).map((s) => appBySlug[s]).filter(Boolean);
      const existing = await prisma.technicalObject.findFirst({ where: { projectId: project.id, type: o.type, name: { equals: o.name, mode: 'insensitive' } } });
      const base = {
        description: o.description ?? undefined,
        packageName: o.packageName ?? undefined,
        metadata: o.metadata ?? undefined,
      };
      let obj;
      if (existing) {
        obj = await prisma.technicalObject.update({
          where: { id: existing.id },
          data: { ...base, applications: appIds.length ? { connect: appIds.map((id) => ({ id })) } : undefined },
        });
        stats.objectsUpdated++;
      } else {
        obj = await prisma.technicalObject.create({
          data: {
            ...base,
            projectId: project.id,
            name: o.name,
            type: o.type,
            status: input.markAs,
            createdById: user.id,
            applications: appIds.length ? { connect: appIds.map((id) => ({ id })) } : undefined,
          },
        });
        stats.objectsCreated++;
      }
      if (API_TYPES.includes(o.type) && o.api?.endpoint) {
        const apiData = { httpMethod: 'GET', ...o.api };
        await prisma.aPI.upsert({ where: { objectId: obj.id }, update: apiData, create: { ...apiData, objectId: obj.id } });
      }
      if (TABLE_TYPES.includes(o.type)) {
        const t = await prisma.sAPTable.upsert({
          where: { objectId: obj.id },
          update: o.table ? { ...o.table, tableName: o.table.tableName || o.name } : {},
          create: { objectId: obj.id, tableName: o.table?.tableName || o.name, tableClass: o.table?.tableClass ?? null, isStandard: o.table?.isStandard ?? !/^[ZY]/i.test(o.name) },
        });
        if (o.fields?.length) {
          await prisma.tableField.deleteMany({ where: { tableId: t.id } });
          await prisma.tableField.createMany({ data: o.fields.map((f, i) => ({ ...f, position: f.position ?? i, tableId: t.id })) });
        }
      }
      idByKey[key(o.type, o.name)] = obj.id;
    } catch (e) {
      stats.errors.push(`${o.type} ${o.name}: ${e.message.split('\n').pop()}`);
    }
  }

  async function resolve(ref) {
    const k = key(ref.type, ref.name);
    if (idByKey[k]) return idByKey[k];
    const found = await prisma.technicalObject.findFirst({ where: { projectId: project.id, type: ref.type, name: { equals: ref.name, mode: 'insensitive' } } });
    if (found) idByKey[k] = found.id;
    return found?.id;
  }

  for (const r of input.relationships) {
    const [sourceId, targetId] = [await resolve(r.source), await resolve(r.target)];
    if (!sourceId || !targetId) {
      stats.errors.push(`Relationship ${r.source.name} → ${r.target.name}: object not found`);
      continue;
    }
    const exists = await prisma.objectRelationship.findUnique({ where: { sourceId_targetId_type: { sourceId, targetId, type: r.type } } });
    if (exists) {
      stats.relationshipsSkipped++;
      continue;
    }
    await prisma.objectRelationship.create({
      data: { sourceId, targetId, type: r.type, description: r.description, origin: 'IMPORTED', status: input.markAs, createdById: user.id },
    });
    stats.relationshipsCreated++;
  }

  await logActivity(user, 'IMPORT', 'Project', project.id, `Imported ${stats.objectsCreated + stats.objectsUpdated} objects and ${stats.relationshipsCreated} relationships into ${project.key}`, stats);
  return json({ stats });
});
