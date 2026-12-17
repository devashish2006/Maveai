import { api, json, HttpError } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { getLLM, LLMError } from '@/lib/ai/llm';

// Lists models available to the configured Groq key (to pick a currently supported one).
export const GET = api(async () => {
  await requireApiUser('settings.manage');
  try {
    return json({ models: await getLLM().listModels() });
  } catch (e) {
    if (e instanceof LLMError) throw new HttpError(e.status === 429 ? 429 : 400, e.message);
    throw e;
  }
});
