'use client';

import { useMemo, useState } from 'react';
import { X, Check } from 'lucide-react';
import clsx from 'clsx';

// Searchable multi-select. options: [{ value, label, hint }]
export function MultiSelect({ options, value, onChange, placeholder = 'Search…', maxHeight = 220, emptyText = 'No options' }) {
  const [q, setQ] = useState('');
  const selected = useMemo(() => new Set(value), [value]);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => `${o.label} ${o.hint || ''}`.toLowerCase().includes(s)) : options;
  }, [q, options]);
  const byValue = useMemo(() => Object.fromEntries(options.map((o) => [o.value, o])), [options]);

  function toggle(v) {
    onChange(selected.has(v) ? value.filter((x) => x !== v) : [...value, v]);
  }

  return (
    <div className="rounded-md border border-line-strong bg-white shadow-sm">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1 border-b border-line p-2">
          {value.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded bg-accent-soft px-1.5 py-0.5 text-xs text-accent">
              {byValue[v]?.label || v}
              <button type="button" onClick={() => toggle(v)} aria-label="Remove">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        className="h-8 w-full border-b border-line px-3 text-[13px] focus:outline-none"
      />
      <div className="overflow-y-auto p-1" style={{ maxHeight }}>
        {filtered.length === 0 && <div className="px-2 py-2 text-xs text-navy-400">{emptyText}</div>}
        {filtered.map((o) => (
          <button
            type="button"
            key={o.value}
            onClick={() => toggle(o.value)}
            className={clsx(
              'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-canvas',
              selected.has(o.value) && 'bg-accent-soft/60'
            )}
          >
            <span className={clsx('flex size-4 shrink-0 items-center justify-center rounded border', selected.has(o.value) ? 'border-accent bg-accent text-white' : 'border-line-strong')}>
              {selected.has(o.value) && <Check className="size-3" />}
            </span>
            <span className="min-w-0 flex-1 truncate text-navy-900">{o.label}</span>
            {o.hint && <span className="shrink-0 text-[11px] text-navy-400">{o.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
