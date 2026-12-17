import 'server-only';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds } from '@/lib/access';
import { embedQuery, getEmbeddingProvider } from '@/lib/ai/embeddings';

const STOP = new Set(
  'the a an and or of to in on for with by is are was were be this that these those what which who how why when where does do did can could should would explain describe tell me about show list give from into as at it its their there my our your please complete flow process used using use'.split(
    ' '
  )
);

export function queryTerms(q) {
  const tokens = (q.toLowerCase().match(/[a-z0-9_/.]{2,}/g) || []).map((t) => t.replace(/^[./]+|[./]+$/g, '')).filter((t) => t.length >= 2);
  return [...new Set(tokens.filter((t) => !STOP.has(t)))].slice(0, 12);
}

// Builds the SQL filter that restricts chunks to documents the user may read.
async function scopeSql(user, { projectId, applicationId, documentIds, codeFileIds }) {
  const projectIds = (await accessibleProjectIds(user)).filter((p) => !projectId || p === projectId);
  const params = [projectIds];
  let sql = `d."projectId" = ANY($1::text[]) AND d."processingStatus" = 'INDEXED' AND v."version" = d."currentVersion"`;
  if (user.role !== 'ADMIN') {
    params.push(user.id);
    sql += ` AND (d."confidentiality" = 'INTERNAL' OR d."uploadedById" = $${params.length})`;
  }
  if (applicationId) {
    // Application AI inherits project-wide knowledge (documents without an application).
    params.push(applicationId);
    sql += ` AND (d."applicationId" = $${params.length} OR d."applicationId" IS NULL)`;
  }
  if (documentIds?.length || codeFileIds?.length) {
    const ors = [];
    if (documentIds?.length) {
      params.push(documentIds);
      ors.push(`c."documentId" = ANY($${params.length}::text[])`);
    }
    if (codeFileIds?.length) {
      params.push(codeFileIds);
      ors.push(`c."codeFileId" = ANY($${params.length}::text[])`);
    }
    sql += ` AND (${ors.join(' OR ')})`;
  }
  return { sql, params };
}

const CHUNK_COLS = `c."id", c."documentId", c."versionId", c."codeFileId", c."content", c."sourceName", c."pageNumber", c."lineStart", c."lineEnd", c."sectionHint",
  d."title", d."category", d."applicationId", d."reviewStatus"`;
const FROM = `FROM "DocumentChunk" c JOIN "Document" d ON d."id" = c."documentId" JOIN "DocumentVersion" v ON v."id" = c."versionId"`;

// Hybrid retrieval: semantic (pgvector) when embeddings are configured, plus
// full-text search; ILIKE keyword matching as a last-resort fallback.
export async function searchChunks(user, query, opts = {}) {
  const limit = opts.limit || 10;
  const { sql: where, params } = await scopeSql(user, opts);
  const results = new Map();
  let mode = 'keyword';

  if (getEmbeddingProvider()) {
    try {
      const vec = await embedQuery(query);
      if (vec) {
        const p = [...params, vec];
        const rows = await prisma.$queryRawUnsafe(
          `SELECT ${CHUNK_COLS}, 1 - (c."embedding" <=> $${p.length}::vector) AS score ${FROM}
           WHERE ${where} AND c."embedding" IS NOT NULL ORDER BY c."embedding" <=> $${p.length}::vector LIMIT ${limit}`,
          ...p
        );
        rows.forEach((r) => results.set(r.id, { ...r, score: Number(r.score) + 0.5, via: 'semantic' }));
        mode = 'semantic';
      }
    } catch (e) {
      console.warn('[retrieval] semantic search failed, using keyword search:', e.message);
    }
  }

  const terms = queryTerms(query);
  if (terms.length) {
    const p = [...params, terms.join(' OR ')];
    const fts = await prisma.$queryRawUnsafe(
      `SELECT ${CHUNK_COLS}, ts_rank(to_tsvector('english', c."content"), websearch_to_tsquery('english', $${p.length})) AS score ${FROM}
       WHERE ${where} AND to_tsvector('english', c."content") @@ websearch_to_tsquery('english', $${p.length})
       ORDER BY score DESC LIMIT ${limit}`,
      ...p
    );
    fts.forEach((r) => {
      const prev = results.get(r.id);
      results.set(r.id, prev ? { ...prev, score: prev.score + Number(r.score) } : { ...r, score: Number(r.score), via: 'fulltext' });
    });

    if (results.size < Math.min(3, limit)) {
      // Identifiers like Z_FM_NAME or /sap/opu/... are not tokenised well by FTS.
      const likeParams = [...params, terms.map((t) => `%${t}%`)];
      const like = await prisma.$queryRawUnsafe(
        `SELECT ${CHUNK_COLS}, 0.01 AS score ${FROM}
         WHERE ${where} AND c."content" ILIKE ANY($${likeParams.length}::text[]) LIMIT ${limit}`,
        ...likeParams
      );
      like.forEach((r) => !results.has(r.id) && results.set(r.id, { ...r, score: 0.01, via: 'keyword' }));
    }
  }

  // Scoped requests with no query match: fall back to the first chunks of the scoped files.
  if (!results.size && (opts.documentIds?.length || opts.codeFileIds?.length) && opts.fallbackToScope) {
    const rows = await prisma.$queryRawUnsafe(`SELECT ${CHUNK_COLS}, 0 AS score ${FROM} WHERE ${where} ORDER BY c."chunkIndex" LIMIT ${limit}`, ...params);
    rows.forEach((r) => results.set(r.id, { ...r, score: 0, via: 'scope' }));
  }

  return {
    mode,
    chunks: [...results.values()].sort((a, b) => b.score - a.score).slice(0, limit),
  };
}

// Technical objects relevant to the question: names mentioned verbatim + keyword matches.
export async function searchObjects(user, query, { projectId, applicationId, limit = 8 } = {}) {
  const projectIds = (await accessibleProjectIds(user)).filter((p) => !projectId || p === projectId);
  const base = { projectId: { in: projectIds }, ...(applicationId ? { applications: { some: { id: applicationId } } } : {}) };
  const tokens = [...new Set((query.match(/[A-Za-z0-9_/.]{3,}/g) || []).map((t) => t.toUpperCase()))];
  const exact = tokens.length
    ? await prisma.technicalObject.findMany({ where: { projectId: { in: projectIds }, OR: tokens.map((t) => ({ name: { equals: t, mode: 'insensitive' } })) }, select: { id: true } })
    : [];
  const terms = queryTerms(query).filter((t) => t.length >= 3);
  const fuzzy = terms.length
    ? await prisma.technicalObject.findMany({
        where: {
          ...base,
          OR: terms.flatMap((t) => [
            { name: { contains: t, mode: 'insensitive' } },
            { description: { contains: t, mode: 'insensitive' } },
            { api: { endpoint: { contains: t, mode: 'insensitive' } } },
          ]),
        },
        select: { id: true },
        take: limit * 2,
      })
    : [];
  const ids = [...new Set([...exact.map((o) => o.id), ...fuzzy.map((o) => o.id)])].slice(0, limit);
  return { ids, exactIds: exact.map((o) => o.id) };
}

export async function loadObjectsForContext(ids) {
  if (!ids.length) return [];
  return prisma.technicalObject.findMany({
    where: { id: { in: ids } },
    include: {
      applications: { select: { name: true } },
      api: true,
      sapTable: { include: { fields: { orderBy: { position: 'asc' }, take: 60 } } },
      codeFiles: { select: { id: true, path: true, lineCount: true, documentId: true } },
      outgoing: { include: { target: { select: { id: true, name: true, type: true } } } },
      incoming: { include: { source: { select: { id: true, name: true, type: true } } } },
    },
  });
}

// Neighbourhood of a set of objects (for data-flow questions).
export async function neighbourIds(ids, depth = 1) {
  const seen = new Set(ids);
  let frontier = [...ids];
  for (let d = 0; d < depth && frontier.length; d++) {
    const rels = await prisma.objectRelationship.findMany({
      where: { OR: [{ sourceId: { in: frontier } }, { targetId: { in: frontier } }] },
      select: { sourceId: true, targetId: true },
    });
    const next = [];
    for (const r of rels) for (const x of [r.sourceId, r.targetId]) if (!seen.has(x)) (seen.add(x), next.push(x));
    frontier = next;
  }
  return [...seen];
}
