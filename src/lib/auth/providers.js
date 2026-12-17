import 'server-only';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';
import { prisma } from '@/lib/prisma';

// Authentication provider abstraction. Each provider verifies credentials and
// returns the matching platform User (which carries the role), or null.

const localProvider = {
  id: 'local',
  async authenticate(email, password) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active || !user.passwordHash) return null;
    const ok = await bcrypt.compare(password, user.passwordHash);
    return ok ? user : null;
  },
};

const supabaseProvider = {
  id: 'supabase',
  async authenticate(email, password) {
    const url = process.env.SUPABASE_URL;
    const anon = process.env.SUPABASE_ANON_KEY;
    if (!url || !anon) throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required for AUTH_PROVIDER=supabase');
    const client = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data?.user) return null;
    // Platform roles live in our User table; the Supabase user must be provisioned there.
    const user = await prisma.user.findFirst({
      where: { OR: [{ externalId: data.user.id }, { email: data.user.email }] },
    });
    if (!user || !user.active) return null;
    if (!user.externalId) {
      await prisma.user.update({ where: { id: user.id }, data: { externalId: data.user.id } });
    }
    return user;
  },
};

const PROVIDERS = { local: localProvider, supabase: supabaseProvider };

export function getAuthProvider() {
  const id = (process.env.AUTH_PROVIDER || 'local').toLowerCase();
  const provider = PROVIDERS[id];
  if (!provider) throw new Error(`Unknown AUTH_PROVIDER "${id}". Use one of: ${Object.keys(PROVIDERS).join(', ')}`);
  return provider;
}
