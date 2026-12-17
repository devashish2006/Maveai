import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { projectSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { accessibleProjectIds } from '@/lib/access';

export const GET = api(async () => {
  const user = await requireApiUser();
  const ids = await accessibleProjectIds(user);
  const projects = await prisma.project.findMany({ where: { id: { in: ids } }, include: { applications: true }, orderBy: { name: 'asc' } });
  return json({ projects });
});

export const POST = api(async (request) => {
  const user = await requireApiUser('project.manage');
  const input = await parseBody(request, projectSchema);
  const project = await prisma.project.create({ data: { ...input, name: input.name, members: { create: { userId: user.id } } } });
  await logActivity(user, 'CREATE', 'Project', project.id, `Created project ${project.name}`);
  return json({ project }, { status: 201 });
});
