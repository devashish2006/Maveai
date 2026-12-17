import { api, json, parseBody, badRequest, notFound, HttpError } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { chatSchema } from '@/lib/validators';
import { assertProjectAccess, getAccessibleApplication, getAccessibleObject } from '@/lib/access';
import { answerQuestion, citedMarkers, normalizeCitations } from '@/lib/ai/assistant';
import { rateLimit } from '@/lib/rate-limit';
import { logActivity } from '@/lib/activity';

export const maxDuration = 120;

async function resolveScope(user, scope) {
  if (!scope) throw badRequest('Choose a context (project, application or object)');
  if (scope.level === 'OBJECT') {
    if (!scope.objectId) throw badRequest('objectId is required for Object AI');
    const obj = await getAccessibleObject(user, scope.objectId);
    const app = await prisma.application.findFirst({ where: { technicalObjects: { some: { id: obj.id } } }, select: { id: true } });
    return { contextLevel: 'OBJECT', projectId: obj.projectId, applicationId: app?.id || null, objectId: obj.id };
  }
  if (scope.level === 'APPLICATION') {
    if (!scope.applicationId) throw badRequest('applicationId is required for Application AI');
    const app = await getAccessibleApplication(user, scope.applicationId);
    return { contextLevel: 'APPLICATION', projectId: app.projectId, applicationId: app.id, objectId: null };
  }
  if (!scope.projectId) throw badRequest('projectId is required for Project AI');
  await assertProjectAccess(user, scope.projectId);
  return { contextLevel: 'PROJECT', projectId: scope.projectId, applicationId: null, objectId: null };
}

export const POST = api(async (request) => {
  const user = await requireApiUser('ai.ask');
  const limited = rateLimit(`ai:${user.id}`, { limit: 20, windowMs: 60_000 });
  if (!limited.ok) throw new HttpError(429, `Too many questions — please wait ${limited.retryAfter}s.`);
  const input = await parseBody(request, chatSchema);

  let conversation;
  if (input.conversationId) {
    conversation = await prisma.aIConversation.findFirst({ where: { id: input.conversationId, userId: user.id } });
    if (!conversation) throw notFound('Conversation not found');
    // Permissions are re-checked on every question.
    await assertProjectAccess(user, conversation.projectId);
  } else {
    const scope = await resolveScope(user, input.scope);
    conversation = await prisma.aIConversation.create({
      data: { userId: user.id, ...scope, title: input.question.slice(0, 80) },
    });
  }

  await prisma.aIMessage.create({ data: { conversationId: conversation.id, role: 'user', content: input.question } });
  const result = await answerQuestion(user, conversation, input.question);
  const content = normalizeCitations(result.content);
  const cited = citedMarkers(content);

  const message = await prisma.aIMessage.create({
    data: {
      conversationId: conversation.id,
      role: 'assistant',
      content,
      provider: result.provider,
      model: result.model,
      retrievalMode: result.retrievalMode,
      groundingNote: result.groundingNote,
      error: result.error || null,
      promptTokens: result.usage?.prompt_tokens ?? null,
      completionTokens: result.usage?.completion_tokens ?? null,
      citations: {
        create: result.sources.map((s) => ({
          marker: s.marker,
          sourceType: s.sourceType,
          label: s.label.slice(0, 500),
          href: s.href,
          documentId: s.documentId || null,
          chunkId: s.chunkId || null,
          codeFileId: s.codeFileId || null,
          objectId: s.objectId || null,
          processId: s.processId || null,
          pageNumber: s.pageNumber || null,
          lineStart: s.lineStart || null,
          lineEnd: s.lineEnd || null,
          snippet: s.snippet || null,
          cited: cited.has(s.marker),
        })),
      },
    },
    include: { citations: true },
  });
  await prisma.aIConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
  await logActivity(user, 'AI_QUERY', 'AIConversation', conversation.id, `Asked: ${input.question.slice(0, 100)}`);
  return json({ conversation, message });
});
