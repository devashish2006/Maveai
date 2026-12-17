import { api, json, badRequest, forbidden } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { getAccessibleDocument } from '@/lib/access';
import { validateFile, storeVersion } from '@/lib/services/documents';
import { processVersion } from '@/lib/ingest/pipeline';

export const maxDuration = 300;

// Upload a new version of an existing document.
export const POST = api(async (request, { params }) => {
  const user = await requireApiUser('document.upload');
  const { id } = await params;
  const doc = await getAccessibleDocument(user, id);
  if (user.role !== 'ADMIN' && doc.uploadedById !== user.id) throw forbidden('Only the uploader or an admin can add versions');
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file !== 'object') throw badRequest('Select a file');
  validateFile(file);
  const last = await prisma.documentVersion.findFirst({ where: { documentId: id }, orderBy: { version: 'desc' } });
  const nextVersion = (last?.version || 0) + 1;
  const updatedDoc = await prisma.document.update({
    where: { id },
    data: { currentVersion: nextVersion, processingStatus: 'PENDING', processingError: null, reviewStatus: user.role === 'ADMIN' ? doc.reviewStatus : 'IN_REVIEW' },
  });
  const version = await storeVersion({ user, document: updatedDoc, file, version: nextVersion });
  const r = await processVersion(version.id);
  await logActivity(user, 'UPLOAD', 'Document', id, `Uploaded version ${nextVersion} of "${doc.title}"`);
  return json({ version: nextVersion, status: r.ok ? 'INDEXED' : 'FAILED', error: r.error }, { status: 201 });
});
