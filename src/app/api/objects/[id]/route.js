import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { objectUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleObject } from '@/lib/access';
import { updateObject, loadObjectDetail } from '@/lib/services/objects';

export const GET = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  await getAccessibleObject(user, id);
  const object = await loadObjectDetail(id);
  if (user.role !== 'ADMIN') {
    object.documents = object.documents.filter((d) => d.confidentiality === 'INTERNAL' || d.uploadedById === user.id);
  }
  return json({ object });
});

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('object.write');
  const { id } = await params;
  const existing = await getAccessibleObject(user, id);
  const input = await parseBody(request, objectUpdateSchema);
  const object = await updateObject(user, existing, input);
  await logActivity(user, 'UPDATE', 'TechnicalObject', id, `Updated ${object.name}${object.status === 'SUGGESTED' ? ' (suggested change)' : ''}`);
  return json({ object });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('object.delete');
  const { id } = await params;
  const existing = await getAccessibleObject(user, id);
  await prisma.technicalObject.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'TechnicalObject', id, `Deleted ${existing.name}`);
  return json({ ok: true });
});
