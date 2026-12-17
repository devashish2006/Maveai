import { z } from 'zod';
import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds } from '@/lib/access';
import { addRejections } from '@/lib/ai/graph-builder';
import { logActivity } from '@/lib/activity';

const schema = z.object({ ids: z.array(z.string().min(1)).min(1).max(1000), action: z.enum(['accept', 'reject']) });

// Admin review of suggested relationships: accept → VERIFIED, reject → deleted and remembered.
export const POST = api(async (request) => {
  const user = await requireApiUser('relationship.verify');
  const { ids, action } = await parseBody(request, schema);
  const rels = await prisma.objectRelationship.findMany({
    where: { id: { in: ids }, source: { projectId: { in: await accessibleProjectIds(user) } } },
    select: { id: true, sourceId: true, targetId: true, type: true, status: true },
  });
  if (!rels.length) throw badRequest('No matching relationships');
  if (action === 'accept') {
    const r = await prisma.objectRelationship.updateMany({ where: { id: { in: rels.map((x) => x.id) } }, data: { status: 'VERIFIED', verifiedAt: new Date() } });
    await logActivity(user, 'VERIFY', 'ObjectRelationship', null, `Verified ${r.count} relationships`);
    return json({ accepted: r.count });
  }
  const verified = rels.filter((x) => x.status === 'VERIFIED');
  if (verified.length) throw badRequest('Verified relationships cannot be rejected here — delete them explicitly');
  await addRejections(rels.map((x) => `${x.sourceId}|${x.targetId}|${x.type}`));
  const r = await prisma.objectRelationship.deleteMany({ where: { id: { in: rels.map((x) => x.id) } } });
  await logActivity(user, 'REJECT', 'ObjectRelationship', null, `Rejected ${r.count} suggested relationships`);
  return json({ rejected: r.count });
});
