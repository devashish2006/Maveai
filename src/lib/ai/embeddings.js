import 'server-only';
import { prisma } from '@/lib/prisma';

// Embedding provider abstraction — deliberately separate from the LLM (Groq).
//   EMBEDDING_PROVIDER=none               → keyword / full-text retrieval only
//   EMBEDDING_PROVIDER=openai-compatible  → POST {EMBEDDING_BASE_URL}/embeddings
//     works with an approved hosted API or a local server (Ollama, LM Studio, TEI, vLLM)

const BATCH = 32;

export function embeddingConfig() {
  const provider = (process.env.EMBEDDING_PROVIDER || 'none').toLowerCase();
  const baseUrl = (process.env.EMBEDDING_BASE_URL || '').replace(/\/$/, '');
  const model = process.env.EMBEDDING_MODEL || '';
  const dimensions = Number(process.env.EMBEDDING_DIMENSIONS || 0) || null;
  const configured = provider === 'openai-compatible' && !!baseUrl && !!model;
  return { provider, baseUrl, model, dimensions, configured };
}

export function getEmbeddingProvider() {
  const cfg = embeddingConfig();
  if (!cfg.configured) return null;
  return {
    id: cfg.provider,
    model: cfg.model,
    dimensions: cfg.dimensions,
    async embed(texts) {
      const out = [];
      for (let i = 0; i < texts.length; i += BATCH) {
        const batch = texts.slice(i, i + BATCH).map((t) => t.slice(0, 8000));
        const headers = { 'Content-Type': 'application/json' };
        if (process.env.EMBEDDING_API_KEY) headers.Authorization = `Bearer ${process.env.EMBEDDING_API_KEY}`;
        const body = { model: cfg.model, input: batch };
        if (cfg.dimensions && process.env.EMBEDDING_SEND_DIMENSIONS === 'true') body.dimensions = cfg.dimensions;
        let res;
        try {
          res = await fetch(`${cfg.baseUrl}/embeddings`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
        } catch (e) {
          throw new Error(`Embedding service unreachable at ${cfg.baseUrl}: ${e.message}`);
        }
        if (!res.ok) {
          const msg = await res.text().catch(() => '');
          throw new Error(`Embedding request failed (${res.status}): ${msg.slice(0, 300)}`);
        }
        const json = await res.json();
        const vectors = (json.data || []).sort((a, b) => a.index - b.index).map((d) => d.embedding);
        if (vectors.length !== batch.length) throw new Error('Embedding response size mismatch');
        if (cfg.dimensions && vectors[0]?.length !== cfg.dimensions) {
          throw new Error(`Embedding dimension ${vectors[0]?.length} does not match EMBEDDING_DIMENSIONS=${cfg.dimensions}`);
        }
        out.push(...vectors);
      }
      return out;
    },
  };
}

const toVectorLiteral = (v) => `[${v.map((x) => (Number.isFinite(x) ? x : 0)).join(',')}]`;

export async function storeChunkEmbeddings(chunks, vectors) {
  for (let i = 0; i < chunks.length; i++) {
    await prisma.$executeRawUnsafe(`UPDATE "DocumentChunk" SET embedding = $1::vector WHERE id = $2`, toVectorLiteral(vectors[i]), chunks[i].id);
  }
}

export async function embedQuery(text) {
  const provider = getEmbeddingProvider();
  if (!provider) return null;
  const [v] = await provider.embed([text]);
  return toVectorLiteral(v);
}
