import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { stepSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleProcess } from '@/lib/access';

export const POST = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  const process = await getAccessibleProcess(user, id);
  const input = await parseBody(request, stepSchema);
  const { objectIds, ...rest } = input;
  if (objectIds?.length) {
    const n = await prisma.technicalObject.count({ where: { id: { in: objectIds }, projectId: process.application.projectId } });
    if (n !== objectIds.length) throw badRequest('Some technical objects are invalid');
  }
  const last = await prisma.processStep.findFirst({ where: { processId: id }, orderBy: { order: 'desc' } });
  const step = await prisma.processStep.create({
    data: {
      ...rest,
      processId: id,
      order: rest.order ?? (last ? last.order + 1 : 1),
      positionX: rest.positionX ?? 250,
      positionY: rest.positionY ?? (last ? last.positionY + 130 : 0),
      technicalObjects: objectIds?.length ? { connect: objectIds.map((x) => ({ id: x })) } : undefined,
    },
  });
  await logActivity(user, 'CREATE', 'ProcessStep', step.id, `Added step "${step.title}" to "${process.name}"`);
  return json({ step }, { status: 201 });
});
