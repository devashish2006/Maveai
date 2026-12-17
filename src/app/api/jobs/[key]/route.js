import { api, json, forbidden } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { getJob } from '@/lib/jobs';
import { assertProjectAccess } from '@/lib/access';

// Progress of a background job ("demo-data" or "graph:<projectId>").
export const GET = api(async (request, { params }) => {
  const user = await requireApiUser();
  const { key } = await params;
  if (key.startsWith('graph:')) await assertProjectAccess(user, key.slice(6));
  else if (key === 'demo-data') {
    if (user.role !== 'ADMIN') throw forbidden();
  } else throw forbidden();
  return json({ job: await getJob(key) });
});
