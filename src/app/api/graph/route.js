import { api, json } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { buildGraph } from '@/lib/services/graph';
import { getAccessibleApplication, getAccessibleObject } from '@/lib/access';

// GET /api/graph?applicationId=&objectId=&depth=
export const GET = api(async (request) => {
  const user = await requireApiUser();
  const sp = request.nextUrl.searchParams;
  const applicationId = sp.get('applicationId') || undefined;
  const objectId = sp.get('objectId') || undefined;
  const projectId = sp.get('projectId') || undefined;
  if (applicationId) await getAccessibleApplication(user, applicationId);
  if (objectId) await getAccessibleObject(user, objectId);
  const depth = Math.min(Number(sp.get('depth')) || 2, 6);
  return json(await buildGraph(user, { applicationId, objectId, projectId, depth }));
});
