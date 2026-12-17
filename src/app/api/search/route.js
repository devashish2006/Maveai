import { api, json } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { globalSearch } from '@/lib/search';
import { rateLimit } from '@/lib/rate-limit';
import { HttpError } from '@/lib/http';

export const GET = api(async (request) => {
  const user = await requireApiUser();
  if (!rateLimit(`search:${user.id}`, { limit: 120, windowMs: 60_000 }).ok) throw new HttpError(429, 'Too many searches, slow down.');
  const q = request.nextUrl.searchParams.get('q') || '';
  const limit = Math.min(Number(request.nextUrl.searchParams.get('limit')) || 8, 25);
  return json(await globalSearch(user, q, limit));
});
