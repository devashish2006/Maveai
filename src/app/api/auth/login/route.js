import { z } from 'zod';
import { api, json, parseBody, unauthorized } from '@/lib/http';
import { getAuthProvider } from '@/lib/auth/providers';
import { createSession } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required').max(200),
});

export const POST = api(async (request) => {
  const { email, password } = await parseBody(request, schema);
  const user = await getAuthProvider().authenticate(email, password);
  if (!user) throw unauthorized('Invalid email or password');
  await createSession(user);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await logActivity(user, 'LOGIN', 'User', user.id, `${user.name} signed in`);
  return json({ ok: true, user: { id: user.id, name: user.name, role: user.role } });
});
