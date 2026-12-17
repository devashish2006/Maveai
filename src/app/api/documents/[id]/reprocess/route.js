import { api, json, notFound } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { getAccessibleDocument } from '@/lib/access';
import { processVersion } from '@/lib/ingest/pipeline';

export const maxDuration = 300;

// Retry processing of the current version.
export const POST = api(async (request, { params }) => {
  const user = await requireApiUser('document.reprocess');
  const { id } = await params;
  const doc = await getAccessibleDocument(user, id);
  const version = await prisma.documentVersion.findUnique({ where: { documentId_version: { documentId: id, version: doc.currentVersion } } });
  if (!version) throw notFound('No stored file for the current version');
  const r = await processVersion(version.id);
  await logActivity(user, 'REPROCESS', 'Document', id, `Re-processed "${doc.title}" (${r.ok ? 'indexed' : 'failed'})`);
  return json({ status: r.ok ? 'INDEXED' : 'FAILED', error: r.error });
});
