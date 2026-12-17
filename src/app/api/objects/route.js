import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { objectSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { technicalObjectWhere } from '@/lib/access';
import { createObject } from '@/lib/services/objects';
import { OBJECT_TYPE_KEYS } from '@/lib/constants';

// GET /api/objects?type=FUNCTION_MODULE,BAPI&applicationId=&q=&limit=
export const GET = api(async (request) => {
  const user = await requireApiUser();
  const sp = request.nextUrl.searchParams;
  const types = (sp.get('type') || '').split(',').filter((t) => OBJECT_TYPE_KEYS.includes(t));
  const q = (sp.get('q') || '').trim();
  const applicationId = sp.get('applicationId');
  const projectId = sp.get('projectId');
  const limit = Math.min(Number(sp.get('limit')) || 100, 500);
  const where = await technicalObjectWhere(user, {
    ...(types.length ? { type: { in: types } } : {}),
    ...(applicationId ? { applications: { some: { id: applicationId } } } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] } : {}),
  });
  if (projectId) where.projectId = { in: where.projectId.in.filter((p) => p === projectId) };
  const objects = await prisma.technicalObject.findMany({
    where,
    select: { id: true, name: true, type: true, description: true, status: true, projectId: true, updatedAt: true, applications: { select: { id: true, name: true } } },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
    take: limit,
  });
  return json({ objects });
});

export const POST = api(async (request) => {
  const user = await requireApiUser('object.write');
  const input = await parseBody(request, objectSchema);
  const object = await createObject(user, input);
  await logActivity(user, 'CREATE', 'TechnicalObject', object.id, `Created ${object.type.replace(/_/g, ' ').toLowerCase()} ${object.name}`);
  return json({ object }, { status: 201 });
});
