import 'server-only';
import { prisma } from '@/lib/prisma';
import { notFound } from '@/lib/http';

// Project/application scoping. Admins see every project; other users see the
// projects they are members of. These filters are applied before any data
// (including AI retrieval) is read.

export async function accessibleProjectIds(user) {
  if (user.role === 'ADMIN') {
    const all = await prisma.project.findMany({ select: { id: true } });
    return all.map((p) => p.id);
  }
  const rows = await prisma.projectMember.findMany({ where: { userId: user.id }, select: { projectId: true } });
  return rows.map((r) => r.projectId);
}

export async function assertProjectAccess(user, projectId) {
  const ids = await accessibleProjectIds(user);
  if (!ids.includes(projectId)) throw notFound('Project not found');
}

// Prisma `where` fragment for documents the user may read.
export async function documentWhere(user, extra = {}) {
  const projectIds = await accessibleProjectIds(user);
  const where = { projectId: { in: projectIds }, ...extra };
  if (user.role !== 'ADMIN') {
    where.AND = [...(where.AND || []), { OR: [{ confidentiality: 'INTERNAL' }, { uploadedById: user.id }] }];
  }
  return where;
}

export async function technicalObjectWhere(user, extra = {}) {
  const projectIds = await accessibleProjectIds(user);
  return { projectId: { in: projectIds }, ...extra };
}

export async function getAccessibleApplication(user, applicationId) {
  const app = await prisma.application.findUnique({ where: { id: applicationId } });
  if (!app) throw notFound('Application not found');
  await assertProjectAccess(user, app.projectId);
  return app;
}

export async function getAccessibleProcess(user, processId) {
  const process = await prisma.businessProcess.findUnique({
    where: { id: processId },
    include: { application: true },
  });
  if (!process) throw notFound('Process not found');
  await assertProjectAccess(user, process.application.projectId);
  return process;
}

export async function getAccessibleObject(user, objectId) {
  const obj = await prisma.technicalObject.findUnique({ where: { id: objectId } });
  if (!obj) throw notFound('Technical object not found');
  await assertProjectAccess(user, obj.projectId);
  return obj;
}

export async function getAccessibleDocument(user, documentId) {
  const doc = await prisma.document.findFirst({ where: await documentWhere(user, { id: documentId }) });
  if (!doc) throw notFound('Document not found');
  return doc;
}
