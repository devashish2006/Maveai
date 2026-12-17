'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { ShieldCheck } from 'lucide-react';
import { Button, ErrorNote, Field, Input } from '@/components/ui';
import { apiFetch } from '@/lib/client-api';

export function LoginForm({ next, provider }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/login', { method: 'POST', body: { email, password } });
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <Image src="/brand/maventic-logo.png" alt="Maventic" width={2560} height={379} priority className="mb-10 h-auto w-[150px]" />
      <span className="brand-bar" />
      <h1 className="mt-3 text-[26px] font-semibold text-navy-900">Welcome back</h1>
      <p className="mt-1.5 text-[13.5px] text-navy-500">Sign in to Maventic Engineering Intelligence.</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <Field label="Work email" required>
          <Input type="email" autoComplete="email" className="h-11 rounded-lg" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label="Password" required>
          <Input type="password" autoComplete="current-password" className="h-11 rounded-lg" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" className="h-11 w-full text-[15px]" loading={loading}>
          Sign in
        </Button>
      </form>
      <p className="mt-8 flex items-center gap-1.5 text-[11.5px] text-navy-400">
        <ShieldCheck className="size-3.5" />
        {provider === 'supabase' ? 'Supabase Auth' : 'Local accounts'} · AI runs server-side only
      </p>
    </div>
  );
}
