import 'server-only';

// LLM provider abstraction. Groq is the primary provider (OpenAI-compatible API).
// All calls happen server-side; the API key never reaches the browser.
// Add another provider by implementing { id, model, configured, chat(), listModels() }.

export class LLMError extends Error {
  constructor(message, { status, retryAfter, kind } = {}) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
    this.kind = kind || 'error'; // error | rate_limit | config | timeout
  }
}

function openAICompatible({ id, baseUrl, apiKey, model }) {
  const configured = !!apiKey && !!model;

  async function request(pathName, init, attempt = 0) {
    let res;
    try {
      res = await fetch(`${baseUrl}${pathName}`, {
        ...init,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
        signal: AbortSignal.timeout(90000),
      });
    } catch (e) {
      if (e.name === 'TimeoutError') throw new LLMError('The AI provider did not respond in time. Please try again.', { kind: 'timeout' });
      throw new LLMError(`Could not reach the AI provider: ${e.message}`);
    }
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after')) || null;
      if (attempt === 0 && retryAfter !== null && retryAfter <= 8) {
        await new Promise((r) => setTimeout(r, retryAfter * 1000));
        return request(pathName, init, 1);
      }
      throw new LLMError(`The AI provider's rate limit was reached${retryAfter ? `; retry in about ${retryAfter}s` : ''}.`, { status: 429, retryAfter, kind: 'rate_limit' });
    }
    if (res.status >= 500 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1200));
      return request(pathName, init, 1);
    }
    if (!res.ok) {
      let detail = '';
      try {
        const j = await res.json();
        detail = j?.error?.message || JSON.stringify(j).slice(0, 300);
      } catch {
        detail = (await res.text().catch(() => '')).slice(0, 300);
      }
      if (res.status === 401) throw new LLMError('The AI provider rejected the API key (401). Check GROQ_API_KEY.', { status: 401, kind: 'config' });
      if (res.status === 413 || /request too large|tokens per minute/i.test(detail))
        throw new LLMError('The request is larger than the AI provider allows per minute (Groq free tier: ~8K tokens).', { status: 413, kind: 'too_large' });
      if (res.status === 404 || /model/i.test(detail)) throw new LLMError(`AI request failed (${res.status}): ${detail}. Check that GROQ_MODEL is a currently supported model.`, { status: res.status, kind: 'config' });
      throw new LLMError(`AI request failed (${res.status}): ${detail}`, { status: res.status });
    }
    return res.json();
  }

  return {
    id,
    model,
    configured,
    // `extra`: provider-specific options (e.g. reasoning_effort); dropped and retried once if rejected.
    async chat({ messages, temperature = 0.2, maxTokens = 4096, extra }) {
      if (!configured) throw new LLMError('The AI provider is not configured.', { kind: 'config' });
      const send = (opts) => request('/chat/completions', { method: 'POST', body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens, ...opts }) });
      let json;
      try {
        json = await send(extra || {});
      } catch (e) {
        if (!extra || e.status !== 400) throw e;
        json = await send({});
      }
      const content = json?.choices?.[0]?.message?.content?.trim() || '';
      return { content, usage: json?.usage || null, model: json?.model || model };
    },
    async listModels() {
      if (!apiKey) throw new LLMError('GROQ_API_KEY is not set.', { kind: 'config' });
      const json = await request('/models', { method: 'GET' });
      return (json?.data || []).filter((m) => m.active !== false).map((m) => ({ id: m.id, ownedBy: m.owned_by, contextWindow: m.context_window })).sort((a, b) => a.id.localeCompare(b.id));
    },
  };
}

export function getLLM(modelOverride) {
  const provider = (process.env.LLM_PROVIDER || 'groq').toLowerCase();
  if (provider === 'groq') {
    return openAICompatible({
      id: 'groq',
      baseUrl: (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
      apiKey: process.env.GROQ_API_KEY || '',
      model: modelOverride || process.env.GROQ_MODEL || '',
    });
  }
  throw new LLMError(`Unknown LLM_PROVIDER "${provider}"`, { kind: 'config' });
}

export function llmStatus(modelOverride) {
  const llm = getLLM(modelOverride);
  return {
    provider: llm.id,
    model: llm.model || null,
    hasKey: !!process.env.GROQ_API_KEY,
    configured: llm.configured,
    baseUrl: (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
  };
}
