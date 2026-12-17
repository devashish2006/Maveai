import bcrypt from 'bcryptjs';
import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { userCreateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';

const SELECT = { id: true, email: true, name: true, role: true, active: true, lastLoginAt: true, createdAt: true, memberships: { select: { projectId: true } } };

export const GET = api(async () => {
  await requireApiUser('user.manage');
  return json({ users: await prisma.user.findMany({ select: SELECT, orderBy: { name: 'asc' } }) });
});

export const POST = api(async (request) => {
  const admin = await requireApiUser('user.manage');
  const input = await parseBody(request, userCreateSchema);
  if ((process.env.AUTH_PROVIDER || 'local') === 'local' && !input.password) throw badRequest('password: required for local authentication');
  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      role: input.role,
      passwordHash: input.password ? await bcrypt.hash(input.password, 10) : null,
      memberships: input.projectIds?.length ? { create: input.projectIds.map((projectId) => ({ projectId })) } : undefined,
    },
    select: SELECT,
  });
  await logActivity(admin, 'CREATE', 'User', user.id, `Created user ${user.email} (${user.role})`);
  return json({ user }, { status: 201 });
});
