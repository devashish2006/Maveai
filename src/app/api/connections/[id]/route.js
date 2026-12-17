import { api, json, notFound, parseBody } from '@/lib/http';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { getAccessibleProcess } from '@/lib/access';

async function load(user, id) {
  const c = await prisma.processStepConnection.findUnique({ where: { id } });
  if (!c) throw notFound('Connection not found');
  await getAccessibleProcess(user, c.processId);
  return c;
}

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  await load(user, id);
  const { label } = await parseBody(request, z.object({ label: z.string().trim().max(100).nullable() }));
  const connection = await prisma.processStepConnection.update({ where: { id }, data: { label: label || null } });
  return json({ connection });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  await load(user, id);
  await prisma.processStepConnection.delete({ where: { id } });
  return json({ ok: true });
});
