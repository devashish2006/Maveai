import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { applicationSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { assertProjectAccess } from '@/lib/access';

export const POST = api(async (request) => {
  const user = await requireApiUser('project.manage');
  const input = await parseBody(request, applicationSchema);
  await assertProjectAccess(user, input.projectId);
  const app = await prisma.application.create({ data: { ...input, status: input.status || 'UNVERIFIED' } });
  await logActivity(user, 'CREATE', 'Application', app.id, `Created application ${app.name}`);
  return json({ application: app }, { status: 201 });
});
