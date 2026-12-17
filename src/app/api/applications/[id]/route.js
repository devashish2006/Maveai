import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { applicationUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleApplication } from '@/lib/access';

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('project.manage');
  const { id } = await params;
  await getAccessibleApplication(user, id);
  const input = await parseBody(request, applicationUpdateSchema);
  const app = await prisma.application.update({ where: { id }, data: input });
  await logActivity(user, 'UPDATE', 'Application', id, `Updated ${app.name} overview`);
  return json({ application: app });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('project.manage');
  const { id } = await params;
  const app = await getAccessibleApplication(user, id);
  await prisma.application.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'Application', id, `Deleted application ${app.name}`);
  return json({ ok: true });
});
