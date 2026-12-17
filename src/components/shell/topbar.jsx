'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Sparkles, LogOut, Loader2, ChevronDown } from 'lucide-react';
import { apiFetch } from '@/lib/client-api';
import { ROLE_LABELS } from '@/lib/permissions';

const GROUP_LABELS = {
  projects: 'Projects',
  applications: 'Applications',
  processes: 'Business processes',
  objects: 'Technical objects',
  documents: 'Documents',
  code: 'Code',
  chunks: 'Document content',
};

export function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rawResults, setResults] = useState(null);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    const onClick = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await apiFetch(`/api/search?q=${encodeURIComponent(q)}&limit=5`, { signal: ctrl.signal });
        setResults(data);
      } catch (e) {
        if (e.name !== 'AbortError') setResults({ error: e.message });
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const results = q.trim().length >= 2 ? rawResults : null;
  const groups = results?.groups ? Object.entries(results.groups).filter(([, items]) => items.length) : [];

  return (
    <div ref={boxRef} className="relative w-full max-w-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) {
            setOpen(false);
            router.push(`/search?q=${encodeURIComponent(q.trim())}`);
          }
        }}
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-navy-400" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search processes, APIs, function modules, tables, documents, code…"
          className="h-10 w-full rounded-full border border-line bg-canvas pl-10 pr-14 text-[13px] text-navy-900 placeholder:text-navy-400 focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-line bg-white px-1.5 text-[10px] text-navy-400">
          Ctrl K
        </kbd>
      </form>
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-12 z-40 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-pop">
          {loading && !results && (
            <div className="flex items-center gap-2 px-3 py-3 text-[13px] text-navy-500">
              <Loader2 className="size-4 animate-spin" /> Searching…
            </div>
          )}
          {results?.error && <div className="px-3 py-3 text-[13px] text-red-600">{results.error}</div>}
          {results && !results.error && groups.length === 0 && (
            <div className="px-3 py-3 text-[13px] text-navy-500">No results for “{q}”.</div>
          )}
          {groups.map(([key, items]) => (
            <div key={key} className="py-1">
              <div className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-navy-400">
                {GROUP_LABELS[key] || key}
              </div>
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-2.5 py-1.5 hover:bg-canvas"
                >
                  <div className="flex items-center gap-2 text-[13px] font-medium text-navy-900">
                    <span className="truncate">{item.title}</span>
                    {item.badge && <span className="shrink-0 text-[11px] font-normal text-navy-400">{item.badge}</span>}
                  </div>
                  {item.subtitle && <div className="truncate text-xs text-navy-500">{item.subtitle}</div>}
                </Link>
              ))}
            </div>
          ))}
          {results && !results.error && (
            <Link
              href={`/search?q=${encodeURIComponent(q)}`}
              onClick={() => setOpen(false)}
              className="mt-1 block border-t border-line px-2.5 py-2 text-xs font-medium text-accent"
            >
              See all results →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export function Topbar({ user }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 shadow-[0_1px_0_rgba(20,33,74,0.02)] backdrop-blur-md lg:px-8">
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-2">
        <Link
          href="/assistant"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-brand-light px-4 text-[13px] font-semibold text-white shadow-brand transition hover:brightness-110"
        >
          <Sparkles className="size-4 text-orange" /> Ask AI
        </Link>
        <div className="relative">
          <button
            onClick={() => setMenu((m) => !m)}
            className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-canvas"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-white ring-2 ring-orange/70 ring-offset-1">
              {initials}
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-[12px] font-medium text-navy-900">{user.name}</span>
              <span className="block text-[11px] text-navy-500">{ROLE_LABELS[user.role]}</span>
            </span>
            <ChevronDown className="size-3.5 text-navy-400" />
          </button>
          {menu && (
            <div className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-white p-1 shadow-pop">
              <div className="border-b border-line px-2.5 py-2 text-xs text-navy-500">{user.email}</div>
              <button
                onClick={logout}
                disabled={loggingOut}
                className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-navy-700 hover:bg-canvas"
              >
                {loggingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />} Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
