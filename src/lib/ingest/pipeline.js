import 'server-only';
import path from 'node:path';
import { prisma } from '@/lib/prisma';
import { getStorage } from '@/lib/storage';
import { extractFile } from '@/lib/ingest/extract';
import { chunkSegments } from '@/lib/ingest/chunk';
import { extractCodeMetadata, candidateNames } from '@/lib/ingest/metadata';
import { getEmbeddingProvider } from '@/lib/ai/embeddings';
import { storeChunkEmbeddings } from '@/lib/ai/embeddings';

const MAX_STORED_TEXT = 2_000_000;

// File Upload → Storage → Extraction → Chunking → Metadata → PostgreSQL → Embeddings (pgvector)
// A version is only marked INDEXED after every step succeeds.
export async function processVersion(versionId) {
  const version = await prisma.documentVersion.findUnique({ where: { id: versionId }, include: { document: true } });
  if (!version) throw new Error('Version not found');
  const doc = version.document;
  const isCurrent = doc.currentVersion === version.version;

  const setStatus = async (status, error = null, extra = {}) => {
    await prisma.documentVersion.update({ where: { id: versionId }, data: { processingStatus: status, processingError: error, ...extra } });
    if (isCurrent) await prisma.document.update({ where: { id: doc.id }, data: { processingStatus: status, processingError: error } });
  };

  await setStatus('PROCESSING');
  try {
    // 1. Download original from storage
    const buffer = await getStorage().download(version.storagePath);

    // 2. Extract text / code
    const extracted = await extractFile(buffer, version.fileName);
    const totalChars = extracted.segments.reduce((n, s) => n + s.text.trim().length, 0);
    if (totalChars === 0) {
      throw new Error(
        extracted.skipped.length
          ? `No supported text found (skipped: ${extracted.skipped.slice(0, 5).join(', ')}${extracted.skipped.length > 5 ? '…' : ''})`
          : 'No extractable text found. Scanned/image-only PDFs need OCR, which V1 does not support.'
      );
    }

    // 3. Reset previous results of this version (retry-safe)
    await prisma.documentChunk.deleteMany({ where: { versionId } });
    await prisma.codeFile.deleteMany({ where: { versionId } });

    // 4. Metadata extraction (detected ABAP/UI5 references)
    const meta = extractCodeMetadata(extracted.codeFiles);
    const metaByPath = Object.fromEntries(meta.files.map((f) => [f.path, f]));

    // 5. Code files (linked to an existing technical object when names match)
    const codeFileIdByPath = {};
    if (extracted.codeFiles.length) {
      const objects = await prisma.technicalObject.findMany({ where: { projectId: doc.projectId }, select: { id: true, name: true } });
      const byName = new Map(objects.map((o) => [o.name.toUpperCase(), o.id]));
      for (const f of extracted.codeFiles) {
        const match = candidateNames(f.path, metaByPath[f.path]).map((n) => byName.get(n)).find(Boolean);
        const cf = await prisma.codeFile.create({
          data: {
            documentId: doc.id,
            versionId,
            technicalObjectId: match || null,
            path: f.path,
            language: f.language,
            content: f.content,
            lineCount: f.content.split('\n').length,
          },
        });
        codeFileIdByPath[f.path] = cf.id;
        if (match) {
          await prisma.document.update({ where: { id: doc.id }, data: { technicalObjects: { connect: { id: match } } } });
        }
      }
    }

    // 6. Chunking + store in PostgreSQL
    const chunks = chunkSegments(extracted.segments);
    const rows = chunks.map((c, i) => ({
      documentId: doc.id,
      versionId,
      codeFileId: c.kind === 'code' ? codeFileIdByPath[c.sourceName] || null : null,
      chunkIndex: i,
      content: c.content,
      sourceName: c.sourceName,
      pageNumber: c.pageNumber,
      lineStart: c.lineStart,
      lineEnd: c.lineEnd,
      sectionHint: c.sectionHint,
      tokenCount: c.tokenCount,
    }));
    for (let i = 0; i < rows.length; i += 500) await prisma.documentChunk.createMany({ data: rows.slice(i, i + 500) });

    // 7. Embeddings (only when an embedding provider is configured)
    let embeddingStatus = 'NOT_CONFIGURED';
    const embedder = getEmbeddingProvider();
    if (embedder) {
      const saved = await prisma.documentChunk.findMany({ where: { versionId }, select: { id: true, content: true, sourceName: true }, orderBy: { chunkIndex: 'asc' } });
      const vectors = await embedder.embed(saved.map((c) => `${doc.title}\n${path.basename(c.sourceName)}\n${c.content}`));
      await storeChunkEmbeddings(saved, vectors);
      embeddingStatus = 'EMBEDDED';
    }

    const fullText = extracted.segments.map((s) => (s.pageNumber ? `--- Page ${s.pageNumber} ---\n` : s.sectionHint ? `--- ${s.sectionHint} ---\n` : extracted.segments.length > 1 ? `--- ${s.sourceName} ---\n` : '') + s.text).join('\n\n');

    await setStatus('INDEXED', null, {
      processedAt: new Date(),
      pageCount: extracted.pageCount,
      extractedText: fullText.slice(0, MAX_STORED_TEXT),
      embeddingStatus,
      metadata: { ...meta, skipped: extracted.skipped, chunkCount: rows.length, codeFileCount: extracted.codeFiles.length },
    });
    return { ok: true, chunks: rows.length };
  } catch (err) {
    console.error('[ingest] failed', version.fileName, err);
    await setStatus('FAILED', String(err.message || err).slice(0, 1000));
    return { ok: false, error: err.message };
  }
}
