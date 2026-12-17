import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { badRequest, forbidden } from '@/lib/http';
import { can } from '@/lib/permissions';
import { fmMetadataSchema } from '@/lib/validators';
import { assertProjectAccess } from '@/lib/access';

const API_TYPES = ['API', 'ODATA_SERVICE'];
const TABLE_TYPES = ['SAP_TABLE', 'SAP_STRUCTURE'];

// Developers' changes are recorded as SUGGESTED; only admins choose other statuses.
function resolveStatus(user, requested, fallback = 'UNVERIFIED') {
  if (user.role === 'ADMIN') return requested || fallback;
  if (requested === 'VERIFIED') throw forbidden('Only admins can mark objects as verified');
  return 'SUGGESTED';
}

function validateMetadata(type, metadata) {
  if (metadata == null) return metadata;
  if (type === 'FUNCTION_MODULE' || type === 'BAPI') {
    const r = fmMetadataSchema.safeParse(metadata);
    if (!r.success) throw badRequest(`Invalid parameters: ${r.error.issues[0]?.message}`);
    return r.data;
  }
  return metadata;
}

async function assertSameProject(model, ids, projectId, label) {
  if (!ids?.length) return;
  const where = { id: { in: ids } };
  let rows;
  if (model === 'application') rows = await prisma.application.findMany({ where, select: { id: true, projectId: true } });
  if (model === 'process')
    rows = (await prisma.businessProcess.findMany({ where, select: { id: true, application: { select: { projectId: true } } } })).map(
      (r) => ({ id: r.id, projectId: r.application.projectId })
    );
  if (model === 'document') rows = await prisma.document.findMany({ where, select: { id: true, projectId: true } });
  if (rows.length !== ids.length || rows.some((r) => r.projectId !== projectId)) {
    throw badRequest(`Some ${label} do not exist or belong to a different project`);
  }
}

function normalizeFields(fields) {
  const seen = new Set();
  return fields.map((f, i) => {
    const key = f.name.toUpperCase();
    if (seen.has(key)) throw badRequest(`Duplicate field name: ${f.name}`);
    seen.add(key);
    return { ...f, name: f.name, position: f.position ?? i };
  });
}

export async function createObject(user, input) {
  await assertProjectAccess(user, input.projectId);
  await assertSameProject('application', input.applicationIds, input.projectId, 'applications');
  await assertSameProject('process', input.processIds, input.projectId, 'processes');
  await assertSameProject('document', input.documentIds, input.projectId, 'documents');
  if (API_TYPES.includes(input.type) && !input.api?.endpoint) throw badRequest('API endpoint is required for APIs / OData services');

  const metadata = validateMetadata(input.type, input.metadata);
  const status = resolveStatus(user, input.status);

  return prisma.technicalObject.create({
    data: {
      projectId: input.projectId,
      name: input.name,
      type: input.type,
      description: input.description,
      packageName: input.packageName,
      version: input.version || '1.0',
      sourceCode: input.sourceCode,
      metadata: metadata ?? undefined,
      status,
      createdById: user.id,
      applications: input.applicationIds?.length ? { connect: input.applicationIds.map((id) => ({ id })) } : undefined,
      processes: input.processIds?.length ? { connect: input.processIds.map((id) => ({ id })) } : undefined,
      documents: input.documentIds?.length ? { connect: input.documentIds.map((id) => ({ id })) } : undefined,
      api: API_TYPES.includes(input.type) && input.api ? { create: input.api } : undefined,
      sapTable: TABLE_TYPES.includes(input.type)
        ? {
            create: {
              tableName: input.table?.tableName || input.name,
              tableClass: input.table?.tableClass ?? (input.type === 'SAP_STRUCTURE' ? 'INTTAB' : 'TRANSP'),
              deliveryClass: input.table?.deliveryClass ?? null,
              isStandard: input.table?.isStandard ?? !/^[ZY]/i.test(input.name),
              fields: input.fields?.length ? { create: normalizeFields(input.fields) } : undefined,
            },
          }
        : undefined,
    },
  });
}

export async function updateObject(user, existing, input) {
  const type = input.type || existing.type;
  if (input.applicationIds) await assertSameProject('application', input.applicationIds, existing.projectId, 'applications');
  if (input.processIds) await assertSameProject('process', input.processIds, existing.projectId, 'processes');
  if (input.documentIds) await assertSameProject('document', input.documentIds, existing.projectId, 'documents');

  const data = {};
  for (const k of ['name', 'description', 'packageName', 'version', 'sourceCode']) if (k in input) data[k] = input[k];
  if (input.type) data.type = input.type;
  if ('metadata' in input) data.metadata = input.metadata === null ? Prisma.DbNull : validateMetadata(type, input.metadata);
  // Any non-admin edit returns the object to SUGGESTED for review.
  data.status = user.role === 'ADMIN' ? input.status || existing.status : resolveStatus(user, input.status);
  if (input.applicationIds) data.applications = { set: input.applicationIds.map((id) => ({ id })) };
  if (input.processIds) data.processes = { set: input.processIds.map((id) => ({ id })) };
  if (input.documentIds) data.documents = { set: input.documentIds.map((id) => ({ id })) };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.technicalObject.update({ where: { id: existing.id }, data });
    if (API_TYPES.includes(type) && input.api) {
      await tx.aPI.upsert({ where: { objectId: existing.id }, update: input.api, create: { ...input.api, objectId: existing.id } });
    }
    if (TABLE_TYPES.includes(type) && (input.table || input.fields)) {
      const table = await tx.sAPTable.upsert({
        where: { objectId: existing.id },
        update: input.table ? { ...input.table, tableName: input.table.tableName || updated.name } : {},
        create: {
          objectId: existing.id,
          tableName: input.table?.tableName || updated.name,
          tableClass: input.table?.tableClass ?? null,
          deliveryClass: input.table?.deliveryClass ?? null,
          isStandard: input.table?.isStandard ?? !/^[ZY]/i.test(updated.name),
        },
      });
      if (input.fields) {
        await tx.tableField.deleteMany({ where: { tableId: table.id } });
        if (input.fields.length) {
          await tx.tableField.createMany({ data: normalizeFields(input.fields).map((f) => ({ ...f, tableId: table.id })) });
        }
      }
    }
    return updated;
  });
}

export function canEditObject(user) {
  return can(user, 'object.write');
}

// Full object with everything the detail page needs.
export async function loadObjectDetail(objectId) {
  return prisma.technicalObject.findUnique({
    where: { id: objectId },
    include: {
      project: { select: { id: true, key: true, name: true } },
      applications: { select: { id: true, name: true, slug: true } },
      processes: { select: { id: true, name: true, applicationId: true } },
      documents: { select: { id: true, title: true, category: true, processingStatus: true, confidentiality: true, uploadedById: true } },
      codeFiles: { select: { id: true, path: true, language: true, lineCount: true, documentId: true } },
      api: true,
      sapTable: { include: { fields: { orderBy: { position: 'asc' } } } },
      createdBy: { select: { name: true } },
      outgoing: {
        include: { target: { select: { id: true, name: true, type: true, description: true } }, createdBy: { select: { name: true } } },
        orderBy: { type: 'asc' },
      },
      incoming: {
        include: { source: { select: { id: true, name: true, type: true, description: true } }, createdBy: { select: { name: true } } },
        orderBy: { type: 'asc' },
      },
    },
  });
}
