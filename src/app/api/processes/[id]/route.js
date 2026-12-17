import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { processUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleProcess } from '@/lib/access';

export const GET = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  await getAccessibleProcess(user, id);
  const process = await prisma.businessProcess.findUnique({
    where: { id },
    include: {
      steps: { orderBy: { order: 'asc' }, include: { technicalObjects: { select: { id: true, name: true, type: true } } } },
      connections: true,
    },
  });
  return json({ process });
});

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  await getAccessibleProcess(user, id);
  const input = await parseBody(request, processUpdateSchema);
  if (input.status === 'VERIFIED' && user.role !== 'ADMIN' && user.role !== 'FUNCTIONAL_CONSULTANT') delete input.status;
  const process = await prisma.businessProcess.update({ where: { id }, data: input });
  await logActivity(user, 'UPDATE', 'BusinessProcess', id, `Updated process "${process.name}"`);
  return json({ process });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('process.delete');
  const { id } = await params;
  const process = await getAccessibleProcess(user, id);
  await prisma.businessProcess.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'BusinessProcess', id, `Deleted process "${process.name}"`);
  return json({ ok: true });
});
