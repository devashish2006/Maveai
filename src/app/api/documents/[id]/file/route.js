import { api, notFound } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { getAccessibleDocument } from '@/lib/access';
import { getStorage } from '@/lib/storage';

const INLINE = ['application/pdf', 'text/plain', 'image/png', 'image/jpeg'];

// Streams the original file (permission-checked). ?version=N&download=1
export const GET = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const doc = await getAccessibleDocument(user, id);
  const v = Number(request.nextUrl.searchParams.get('version')) || doc.currentVersion;
  const version = await prisma.documentVersion.findUnique({ where: { documentId_version: { documentId: id, version: v } } });
  if (!version) throw notFound('Version not found');
  const buffer = await getStorage().download(version.storagePath);
  const type = version.mimeType || 'application/octet-stream';
  const download = request.nextUrl.searchParams.get('download') === '1' || !INLINE.includes(type);
  return new Response(buffer, {
    headers: {
      'Content-Type': type,
      'Content-Length': String(buffer.length),
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(version.fileName)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
