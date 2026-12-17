import { z } from 'zod';
import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { getAccessibleObject } from '@/lib/access';
import { verificationStatus } from '@/lib/validators';

export const POST = api(async (request, { params }) => {
  const user = await requireApiUser('object.verify');
  const { id } = await params;
  await getAccessibleObject(user, id);
  const { status } = await parseBody(request, z.object({ status: verificationStatus }));
  const object = await prisma.technicalObject.update({ where: { id }, data: { status } });
  await logActivity(user, 'VERIFY', 'TechnicalObject', id, `Marked ${object.name} as ${status.toLowerCase()}`);
  return json({ object });
});
