import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { projectSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { assertProjectAccess } from '@/lib/access';

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('project.manage');
  const { id } = await params;
  await assertProjectAccess(user, id);
  const input = await parseBody(request, projectSchema.partial());
  const project = await prisma.project.update({ where: { id }, data: input });
  await logActivity(user, 'UPDATE', 'Project', id, `Updated project ${project.name}`);
  return json({ project });
});
