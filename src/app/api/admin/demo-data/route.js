import { z } from 'zod';
import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { startJob } from '@/lib/jobs';
import { loadDemoData, removeDemoData } from '@/lib/demo/loader';
import { buildGraphWithAI } from '@/lib/ai/graph-builder';

export const maxDuration = 300;

// Loads the clearly-labelled DEMO dataset (admin). Optionally starts the AI graph build afterwards.
export const POST = api(async (request) => {
  const user = await requireApiUser('settings.manage');
  const { buildGraph } = await parseBody(request, z.object({ buildGraph: z.boolean().optional() }));
  const job = await startJob('demo-data', 'Demo data load', async (report) => {
    const result = await loadDemoData(user, report);
    if (buildGraph !== false) {
      await startJob(`graph:${result.projectId}`, 'AI graph build', (r) => buildGraphWithAI(user, { projectId: result.projectId }, r));
      result.summary += ' The AI is now building the relationship graph from the documents.';
    }
    return result;
  });
  return json({ job }, { status: 202 });
});

export const DELETE = api(async () => {
  const user = await requireApiUser('settings.manage');
  const { removed } = await removeDemoData(user);
  return json({ removed });
});
