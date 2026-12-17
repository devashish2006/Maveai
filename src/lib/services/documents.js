import 'server-only';
import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { badRequest, forbidden } from '@/lib/http';
import { canUploadCategory } from '@/lib/permissions';
import { DOCUMENT_CATEGORIES } from '@/lib/constants';
import { getStorage, safeFileName } from '@/lib/storage';
import { isSupported } from '@/lib/ingest/extract';

export function maxUploadBytes() {
  return (Number(process.env.MAX_UPLOAD_MB) || 25) * 1024 * 1024;
}

export function validateFile(file) {
  if (!file || typeof file.arrayBuffer !== 'function') throw badRequest('No file received');
  if (!file.name) throw badRequest('File name missing');
  if (!isSupported(file.name)) throw badRequest(`Unsupported file type: ${file.name}`);
  if (file.size === 0) throw badRequest(`${file.name} is empty`);
  if (file.size > maxUploadBytes()) throw badRequest(`${file.name} exceeds the ${process.env.MAX_UPLOAD_MB || 25} MB limit`);
}

export function validateCategory(user, category) {
  if (!DOCUMENT_CATEGORIES[category]) throw badRequest('Invalid category');
  if (!canUploadCategory(user, category)) throw forbidden(`Your role cannot upload "${DOCUMENT_CATEGORIES[category]}" documents`);
}

// Stores the original in Supabase Storage and creates the DocumentVersion row.
export async function storeVersion({ user, document, file, version }) {
  const buffer = Buffer.from(await file.arrayBuffer());
  const storagePath = `${document.projectId}/${document.id}/v${version}/${safeFileName(file.name)}`;
  const storage = getStorage();
  await storage.upload(storagePath, buffer, file.type);
  return prisma.documentVersion.create({
    data: {
      documentId: document.id,
      version,
      fileName: file.name,
      mimeType: file.type || null,
      fileSize: buffer.length,
      storageBucket: storage.bucket(),
      storagePath,
      checksum: crypto.createHash('sha256').update(buffer).digest('hex'),
      uploadedById: user.id,
    },
  });
}
