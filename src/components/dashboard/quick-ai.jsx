'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, ArrowRight } from 'lucide-react';
import { Select } from '@/components/ui';

const SUGGESTIONS = [
  'Explain the complete Inbound process.',
  'Explain the Outbound business flow.',
  'Which tables are used in this process?',
  'What is the complete frontend-to-backend flow?',
];

export function QuickAI({ projects }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const apps = projects.flatMap((p) => p.applications.map((a) => ({ ...a, projectKey: p.key, projectId: p.id })));
  const [scope, setScope] = useState(projects[0] ? `project:${projects[0].id}` : '');

  function go(question) {
    const text = (question ?? q).trim();
    if (!text) return;
    const params = new URLSearchParams({ q: text });
    const [kind, id] = scope.split(':');
    if (kind === 'project') params.set('project', id);
    if (kind === 'app') params.set('app', id);
    router.push(`/assistant?${params.toString()}`);
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-white p-6 shadow-card">
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-orange/10 blur-2xl" />
      <div className="relative mb-4 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-light text-white shadow-brand">
          <Sparkles className="size-5 text-orange" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-navy-900">Ask the engineering assistant</h2>
          <p className="text-xs text-navy-500">Grounded in indexed MDEW knowledge, with source citations.</p>
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
        className="relative flex flex-col gap-2 sm:flex-row"
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask about a process, API, function module, table…"
          className="h-11 flex-1 rounded-xl border border-line-strong bg-canvas/60 px-4 text-sm text-navy-900 placeholder:text-navy-400 focus:border-brand focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15"
        />
        <Select value={scope} onChange={(e) => setScope(e.target.value)} className="h-11 rounded-xl sm:w-52">
          {projects.map((p) => (
            <option key={p.id} value={`project:${p.id}`}>
              {p.name} (project)
            </option>
          ))}
          {apps.map((a) => (
            <option key={a.id} value={`app:${a.id}`}>
              {a.projectKey} › {a.name}
            </option>
          ))}
        </Select>
        <button className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-dark">
          Ask <ArrowRight className="size-4" />
        </button>
      </form>
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => go(s)}
            className="rounded-full border border-line bg-white px-3 py-1 text-xs text-navy-600 transition hover:border-orange/60 hover:bg-orange-soft hover:text-navy-900"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
