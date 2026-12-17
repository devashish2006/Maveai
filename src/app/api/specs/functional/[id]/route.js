import { api, json, parseBody, notFound } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { functionalSpecUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleApplication, getAccessibleDocument } from '@/lib/access';

async function load(user, id) {
  const spec = await prisma.functionalSpecification.findUnique({ where: { id } });
  if (!spec) throw notFound('Specification not found');
  await getAccessibleApplication(user, spec.applicationId);
  return spec;
}

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('spec.functional.write');
  const { id } = await params;
  await load(user, id);
  const input = await parseBody(request, functionalSpecUpdateSchema);
  if (input.documentId) await getAccessibleDocument(user, input.documentId);
  const spec = await prisma.functionalSpecification.update({ where: { id }, data: input });
  await logActivity(user, 'UPDATE', 'FunctionalSpecification', id, `Updated functional spec "${spec.title}"`);
  return json({ spec });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('spec.functional.write');
  const { id } = await params;
  const spec = await load(user, id);
  await prisma.functionalSpecification.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'FunctionalSpecification', id, `Deleted functional spec "${spec.title}"`);
  return json({ ok: true });
});
