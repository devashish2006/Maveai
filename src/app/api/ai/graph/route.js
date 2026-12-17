import { z } from 'zod';
import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { assertProjectAccess, getAccessibleApplication } from '@/lib/access';
import { startJob } from '@/lib/jobs';
import { buildGraphWithAI } from '@/lib/ai/graph-builder';
import { logActivity } from '@/lib/activity';

const schema = z.object({ projectId: z.string().min(1), applicationId: z.string().min(1).nullish(), useLLM: z.boolean().optional() });

// Starts the AI graph build (admin). Results are SUGGESTED relationships for review.
export const POST = api(async (request) => {
  const user = await requireApiUser('relationship.verify');
  const input = await parseBody(request, schema);
  await assertProjectAccess(user, input.projectId);
  if (input.applicationId) await getAccessibleApplication(user, input.applicationId);
  const job = await startJob(`graph:${input.projectId}`, 'AI graph build', async (report) => {
    const result = await buildGraphWithAI(user, { projectId: input.projectId, applicationId: input.applicationId || null, useLLM: input.useLLM !== false }, report);
    await logActivity(user, 'AI_GRAPH', 'Project', input.projectId, result.summary, { created: result.created, codeFound: result.codeFound, aiFound: result.aiFound });
    return result;
  });
  return json({ job }, { status: 202 });
});
