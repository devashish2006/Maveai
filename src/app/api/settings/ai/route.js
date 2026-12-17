import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { aiSettingsSchema } from '@/lib/validators';
import { getAISettings, saveAISettings } from '@/lib/settings';
import { llmStatus } from '@/lib/ai/llm';
import { embeddingConfig } from '@/lib/ai/embeddings';
import { logActivity } from '@/lib/activity';

export const GET = api(async () => {
  await requireApiUser('settings.manage');
  const settings = await getAISettings();
  return json({ settings, llm: llmStatus(settings.model || undefined), embeddings: embeddingConfig() });
});

export const PUT = api(async (request) => {
  const user = await requireApiUser('settings.manage');
  const input = await parseBody(request, aiSettingsSchema);
  const settings = await saveAISettings({ ...input, model: input.model || null });
  await logActivity(user, 'UPDATE', 'AppSetting', 'ai', `Updated AI settings (model: ${settings.model || 'env default'}, source code to AI: ${settings.allowSourceCode ? 'allowed' : 'withheld'})`);
  return json({ settings });
});
