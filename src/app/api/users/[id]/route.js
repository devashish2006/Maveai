import bcrypt from 'bcryptjs';
import { api, json, parseBody, badRequest, notFound } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { userUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';

export const PATCH = api(async (request, { params }) => {
  const admin = await requireApiUser('user.manage');
  const { id } = await params;
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw notFound('User not found');
  const input = await parseBody(request, userUpdateSchema);
  if (id === admin.id && (input.active === false || (input.role && input.role !== 'ADMIN'))) throw badRequest('You cannot deactivate or demote yourself');
  const data = {};
  if (input.name) data.name = input.name;
  if (input.role) data.role = input.role;
  if (typeof input.active === 'boolean') data.active = input.active;
  if (input.password) data.passwordHash = await bcrypt.hash(input.password, 10);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data });
    if (input.projectIds) {
      await tx.projectMember.deleteMany({ where: { userId: id } });
      if (input.projectIds.length) await tx.projectMember.createMany({ data: input.projectIds.map((projectId) => ({ userId: id, projectId })) });
    }
  });
  await logActivity(admin, 'UPDATE', 'User', id, `Updated user ${existing.email}`);
  return json({ ok: true });
});
