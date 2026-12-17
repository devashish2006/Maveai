import { api, json, parseBody, notFound, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { stepUpdateSchema } from '@/lib/validators';
import { getAccessibleProcess } from '@/lib/access';
import { logActivity } from '@/lib/activity';

async function loadStep(user, id) {
  const step = await prisma.processStep.findUnique({ where: { id } });
  if (!step) throw notFound('Step not found');
  const process = await getAccessibleProcess(user, step.processId);
  return { step, process };
}

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  const { process } = await loadStep(user, id);
  const { objectIds, ...rest } = await parseBody(request, stepUpdateSchema);
  if (objectIds?.length) {
    const n = await prisma.technicalObject.count({ where: { id: { in: objectIds }, projectId: process.application.projectId } });
    if (n !== objectIds.length) throw badRequest('Some technical objects are invalid');
  }
  const step = await prisma.processStep.update({
    where: { id },
    data: { ...rest, technicalObjects: objectIds ? { set: objectIds.map((x) => ({ id: x })) } : undefined },
  });
  await logActivity(user, 'UPDATE', 'ProcessStep', id, `Updated step "${step.title}" in "${process.name}"`);
  return json({ step });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  const { step, process } = await loadStep(user, id);
  await prisma.processStep.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'ProcessStep', id, `Deleted step "${step.title}" from "${process.name}"`);
  return json({ ok: true });
});
