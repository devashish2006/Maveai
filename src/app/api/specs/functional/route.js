import { api, json, parseBody, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { functionalSpecSchema } from '@/lib/validators';
import { logActivity } from '@/lib/activity';
import { getAccessibleApplication, getAccessibleDocument, getAccessibleProcess } from '@/lib/access';

export const POST = api(async (request) => {
  const user = await requireApiUser('spec.functional.write');
  const input = await parseBody(request, functionalSpecSchema);
  const app = await getAccessibleApplication(user, input.applicationId);
  if (input.documentId) await getAccessibleDocument(user, input.documentId);
  if (input.processId) {
    const p = await getAccessibleProcess(user, input.processId);
    if (p.applicationId !== app.id) throw badRequest('Process belongs to a different application');
  }
  const spec = await prisma.functionalSpecification.create({ data: { ...input, status: input.status || 'UNVERIFIED' } });
  await logActivity(user, 'CREATE', 'FunctionalSpecification', spec.id, `Created functional spec "${spec.title}" for ${app.name}`);
  return json({ spec }, { status: 201 });
});
