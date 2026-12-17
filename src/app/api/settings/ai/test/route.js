import { api, json } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { getLLM } from '@/lib/ai/llm';
import { getAISettings } from '@/lib/settings';
import { getEmbeddingProvider } from '@/lib/ai/embeddings';

// Connectivity test for the LLM and embedding providers (no company data is sent).
export const POST = api(async () => {
  await requireApiUser('settings.manage');
  const settings = await getAISettings();
  const out = { llm: null, embeddings: null };
  const llm = getLLM(settings.model || undefined);
  try {
    const t = Date.now();
    const r = await llm.chat({ messages: [{ role: 'user', content: 'Reply with the single word: OK' }], maxTokens: 300, temperature: 0 });
    out.llm = { ok: true, model: r.model, ms: Date.now() - t, reply: r.content.slice(0, 20) };
  } catch (e) {
    out.llm = { ok: false, error: e.message };
  }
  const emb = getEmbeddingProvider();
  if (!emb) out.embeddings = { ok: false, error: 'Not configured (EMBEDDING_PROVIDER=none) — keyword/full-text search is used.' };
  else {
    try {
      const [v] = await emb.embed(['connectivity test']);
      out.embeddings = { ok: true, dimensions: v.length, model: emb.model };
    } catch (e) {
      out.embeddings = { ok: false, error: e.message };
    }
  }
  return json(out);
});
