import { api, json } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { getAccessibleObject } from '@/lib/access';
import { traceFlow } from '@/lib/services/graph';

export const GET = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { id } = await params;
  await getAccessibleObject(user, id);
  return json(await traceFlow(user, id));
});
