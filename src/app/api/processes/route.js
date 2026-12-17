import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { processSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { accessibleProjectIds, getAccessibleApplication } from '@/lib/access';

export const GET = api(async (request) => {
  const user = await requireApiUser();
  const appId = request.nextUrl.searchParams.get('applicationId');
  const ids = await accessibleProjectIds(user);
  const processes = await prisma.businessProcess.findMany({
    where: { application: { projectId: { in: ids } }, ...(appId ? { applicationId: appId } : {}) },
    select: { id: true, name: true, applicationId: true, status: true, application: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });
  return json({ processes });
});

export const POST = api(async (request) => {
  const user = await requireApiUser('process.write');
  const input = await parseBody(request, processSchema);
  const app = await getAccessibleApplication(user, input.applicationId);
  const process = await prisma.businessProcess.create({
    data: {
      ...input,
      status: input.status || 'UNVERIFIED',
      steps: {
        create: [
          { title: 'Start', stepType: 'START', order: 1, positionX: 250, positionY: 0 },
          { title: 'End', stepType: 'END', order: 2, positionX: 250, positionY: 260 },
        ],
      },
    },
  });
  await logActivity(user, 'CREATE', 'BusinessProcess', process.id, `Created process "${process.name}" in ${app.name}`);
  return json({ process }, { status: 201 });
});
