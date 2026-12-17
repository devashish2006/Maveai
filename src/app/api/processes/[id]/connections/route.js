import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { connectionSchema } from '@/lib/validators';
import { getAccessibleProcess } from '@/lib/access';
import { logActivity } from '@/lib/activity';

export const POST = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  const process = await getAccessibleProcess(user, id);
  const input = await parseBody(request, connectionSchema);
  if (input.sourceStepId === input.targetStepId) throw badRequest('A step cannot connect to itself');
  const n = await prisma.processStep.count({ where: { processId: id, id: { in: [input.sourceStepId, input.targetStepId] } } });
  if (n !== 2) throw badRequest('Both steps must belong to this process');
  const connection = await prisma.processStepConnection.create({ data: { ...input, processId: id } });
  await logActivity(user, 'CREATE', 'ProcessStepConnection', connection.id, `Connected steps in "${process.name}"`);
  return json({ connection }, { status: 201 });
});
