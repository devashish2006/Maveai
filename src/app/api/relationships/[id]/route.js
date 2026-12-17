import { api, json, parseBody, notFound, forbidden } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { relationshipUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleObject } from '@/lib/access';

async function load(user, id) {
  const rel = await prisma.objectRelationship.findUnique({ where: { id }, include: { source: true, target: true } });
  if (!rel) throw notFound('Relationship not found');
  await getAccessibleObject(user, rel.sourceId);
  return rel;
}

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('relationship.write');
  const { id } = await params;
  const rel = await load(user, id);
  const input = await parseBody(request, relationshipUpdateSchema);
  if (user.role !== 'ADMIN') {
    if (rel.status === 'VERIFIED') throw forbidden('Only admins can change verified relationships');
    if (input.status && input.status !== 'SUGGESTED') throw forbidden('Only admins can verify relationships');
  }
  const data = { ...input };
  if (input.status === 'VERIFIED' && rel.status !== 'VERIFIED') data.verifiedAt = new Date();
  if (input.status && input.status !== 'VERIFIED') data.verifiedAt = null;
  const relationship = await prisma.objectRelationship.update({ where: { id }, data });
  await logActivity(user, 'UPDATE', 'ObjectRelationship', id, `Updated relationship ${rel.source.name} → ${rel.target.name} (${relationship.type}, ${relationship.status.toLowerCase()})`);
  return json({ relationship });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('relationship.write');
  const { id } = await params;
  const rel = await load(user, id);
  // Admins may delete any relationship; developers only their own unverified suggestions.
  const own = rel.createdById === user.id && rel.status !== 'VERIFIED';
  if (user.role !== 'ADMIN' && !own) throw forbidden('Only admins can delete this relationship');
  await prisma.objectRelationship.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'ObjectRelationship', id, `Deleted relationship ${rel.source.name} ${rel.type} ${rel.target.name}`);
  return json({ ok: true });
});
