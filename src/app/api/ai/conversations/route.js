import { api, json } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

export const GET = api(async (request) => {
  const user = await requireApiUser();
  const applicationId = request.nextUrl.searchParams.get('applicationId');
  const conversations = await prisma.aIConversation.findMany({
    where: { userId: user.id, ...(applicationId ? { applicationId } : {}) },
    orderBy: { updatedAt: 'desc' },
    take: 50,
    select: { id: true, title: true, contextLevel: true, updatedAt: true, application: { select: { name: true } } },
  });
  return json({ conversations });
});
