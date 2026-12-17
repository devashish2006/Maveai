import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { processLinksSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleProcess, documentWhere } from '@/lib/access';

// Replace the set of technical objects and/or documents linked to a process.
export const PUT = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  const process = await getAccessibleProcess(user, id);
  const input = await parseBody(request, processLinksSchema);
  const projectId = process.application.projectId;
  const data = {};
  if (input.objectIds) {
    const n = await prisma.technicalObject.count({ where: { id: { in: input.objectIds }, projectId } });
    if (n !== input.objectIds.length) throw badRequest('Some technical objects are invalid');
    data.technicalObjects = { set: input.objectIds.map((x) => ({ id: x })) };
  }
  if (input.documentIds) {
    const n = await prisma.document.count({ where: await documentWhere(user, { id: { in: input.documentIds }, projectId }) });
    if (n !== input.documentIds.length) throw badRequest('Some documents are invalid');
    data.documents = { set: input.documentIds.map((x) => ({ id: x })) };
  }
  await prisma.businessProcess.update({ where: { id }, data });
  await logActivity(user, 'UPDATE', 'BusinessProcess', id, `Updated links of process "${process.name}"`);
  return json({ ok: true });
});
