import { api, json, parseBody, badRequest, forbidden } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { relationshipSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleObject } from '@/lib/access';

export const POST = api(async (request) => {
  const user = await requireApiUser('relationship.write');
  const input = await parseBody(request, relationshipSchema);
  if (input.sourceId === input.targetId) throw badRequest('An object cannot relate to itself');
  const [source, target] = await Promise.all([getAccessibleObject(user, input.sourceId), getAccessibleObject(user, input.targetId)]);
  if (source.projectId !== target.projectId) throw badRequest('Objects must belong to the same project');
  let status = input.status || 'UNVERIFIED';
  if (user.role !== 'ADMIN') {
    if (input.status === 'VERIFIED') throw forbidden('Only admins can create verified relationships');
    status = 'SUGGESTED';
  }
  const relationship = await prisma.objectRelationship.create({
    data: {
      sourceId: input.sourceId,
      targetId: input.targetId,
      type: input.type,
      description: input.description,
      status,
      origin: 'MANUAL',
      createdById: user.id,
      verifiedAt: status === 'VERIFIED' ? new Date() : null,
    },
  });
  await logActivity(user, 'CREATE', 'ObjectRelationship', relationship.id, `${source.name} ${input.type} ${target.name}`);
  return json({ relationship }, { status: 201 });
});
