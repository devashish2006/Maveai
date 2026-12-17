import { api, json, notFound } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds } from '@/lib/access';

export const GET = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const conversation = await prisma.aIConversation.findFirst({
    where: { id, userId: user.id, projectId: { in: await accessibleProjectIds(user) } },
    include: {
      project: { select: { name: true } },
      application: { select: { name: true } },
      messages: { orderBy: { createdAt: 'asc' }, include: { citations: true } },
    },
  });
  if (!conversation) throw notFound('Conversation not found');
  let objectName = null;
  if (conversation.objectId) objectName = (await prisma.technicalObject.findUnique({ where: { id: conversation.objectId }, select: { name: true } }))?.name;
  return json({ conversation: { ...conversation, objectName } });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const c = await prisma.aIConversation.findFirst({ where: { id, userId: user.id } });
  if (!c) throw notFound('Conversation not found');
  await prisma.aIConversation.delete({ where: { id } });
  return json({ ok: true });
});
