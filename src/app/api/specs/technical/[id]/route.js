import { api, json, parseBody, notFound } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { technicalSpecUpdateSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleApplication, getAccessibleDocument } from '@/lib/access';

async function load(user, id) {
  const spec = await prisma.technicalSpecification.findUnique({ where: { id } });
  if (!spec) throw notFound('Specification not found');
  await getAccessibleApplication(user, spec.applicationId);
  return spec;
}

export const PATCH = api(async (request, { params }) => {
  const user = await requireApiUser('spec.technical.write');
  const { id } = await params;
  await load(user, id);
  const input = await parseBody(request, technicalSpecUpdateSchema);
  if (input.documentId) await getAccessibleDocument(user, input.documentId);
  const spec = await prisma.technicalSpecification.update({ where: { id }, data: input });
  await logActivity(user, 'UPDATE', 'TechnicalSpecification', id, `Updated technical spec "${spec.title}"`);
  return json({ spec });
});

export const DELETE = api(async (request, { params }) => {
  const user = await requireApiUser('spec.technical.write');
  const { id } = await params;
  const spec = await load(user, id);
  await prisma.technicalSpecification.delete({ where: { id } });
  await logActivity(user, 'DELETE', 'TechnicalSpecification', id, `Deleted technical spec "${spec.title}"`);
  return json({ ok: true });
});
