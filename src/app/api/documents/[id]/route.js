import { api, json, parseBody, forbidden, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { documentUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleDocument, getAccessibleApplication } from '@/lib/access';
import { can, canUploadCategory } from '@/lib/permissions';
import { getStorage } from '@/lib/storage';

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('document.edit');
  const { id } = await params;
  const doc = await getAccessibleDocument(user, id);
  if (user.role !== 'ADMIN' && doc.uploadedById !== user.id) throw forbidden('Only the uploader or an admin can edit this document');
  const input = await parseBody(request, documentUpdateSchema);
  if (input.reviewStatus && !can(user, 'document.review')) throw forbidden('Only admins can change the review status');
  if (input.category && !canUploadCategory(user, input.category)) throw forbidden('Your role cannot use that category');
  if (input.applicationId) {
    const app = await getAccessibleApplication(user, input.applicationId);
    if (app.projectId !== doc.projectId) throw badRequest('Application belongs to a different project');
  }
  const { processIds, objectIds, ...rest } = input;
  if (processIds && (await prisma.businessProcess.count({ where: { id: { in: processIds }, application: { projectId: doc.projectId } } })) !== processIds.length)
    throw badRequest('Invalid process selection');
  if (objectIds && (await prisma.technicalObject.count({ where: { id: { in: objectIds }, projectId: doc.projectId } })) !== objectIds.length)
    throw badRequest('Invalid technical object selection');
  const updated = await prisma.document.update({
    where: { id },
    data: {
      ...rest,
      processes: processIds ? { set: processIds.map((x) => ({ id: x })) } : undefined,
      technicalObjects: objectIds ? { set: objectIds.map((x) => ({ id: x })) } : undefined,
    },
  });
  await logActivity(user, 'UPDATE', 'Document', id, `Updated metadata of "${updated.title}"`);
  return json({ document: updated });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('document.delete');
  const { id } = await params;
  const doc = await getAccessibleDocument(user, id);
  const versions = await prisma.documentVersion.findMany({ where: { documentId: id }, select: { storagePath: true } });
  await prisma.document.delete({ where: { id } });
  await getStorage().remove(versions.map((v) => v.storagePath));
  await logActivity(user, 'DELETE', 'Document', id, `Deleted "${doc.title}"`);
  return json({ ok: true });
});
