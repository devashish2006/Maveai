import 'server-only';
import { prisma } from '@/lib/prisma';

// AI settings: environment defaults, overridable by admins (stored in AppSetting).
const DEFAULTS = () => ({
  model: null, // null → use GROQ_MODEL
  temperature: 0.2,
  maxSources: 12,
  allowSourceCode: process.env.AI_ALLOW_SOURCE_CODE === 'true',
});

export async function getAISettings() {
  const row = await prisma.appSetting.findUnique({ where: { key: 'ai' } });
  return { ...DEFAULTS(), ...(row?.value || {}) };
}

export async function saveAISettings(patch) {
  const current = await getAISettings();
  const value = { ...current, ...patch };
  await prisma.appSetting.upsert({ where: { key: 'ai' }, update: { value }, create: { key: 'ai', value } });
  return value;
}
