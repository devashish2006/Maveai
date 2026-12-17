'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, Cpu, Upload } from 'lucide-react';
import clsx from 'clsx';
import { Button, Card, EmptyState, Select } from '@/components/ui';
import { ObjectTypeBadge, VerificationBadge } from '@/components/badges';
import { OBJECT_TYPES, VERIFICATION, href } from '@/lib/constants';
import { formatDate } from '@/lib/format';

// variant: 'default' | 'api' | 'fm' | 'table' — adds type-specific columns.
export function ObjectCatalog({ objects, types, applications = [], canCreate, createQuery = '', variant = 'default', defaultAppId = '', showAppFilter = true, emptyTitle, importHref }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [appId, setAppId] = useState(defaultAppId);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return objects.filter((o) => {
      if (type && o.type !== type) return false;
      if (status && o.status !== status) return false;
      if (appId && !o.applications.some((a) => a.id === appId)) return false;
      if (!s) return true;
      return [o.name, o.description, o.api?.endpoint, o.packageName].filter(Boolean).join(' ').toLowerCase().includes(s);
    });
  }, [objects, q, type, status, appId]);

  const counts = useMemo(() => {
    const c = {};
    objects.forEach((o) => (c[o.type] = (c[o.type] || 0) + 1));
    return c;
  }, [objects]);

  const newHref = `/technical/new${createQuery ? `?${createQuery}` : ''}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by name, description, endpoint, package…"
            className="h-9 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-[13px] shadow-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
        {showAppFilter && applications.length > 0 && (
          <Select value={appId} onChange={(e) => setAppId(e.target.value)} className="w-44">
            <option value="">All applications</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-44">
          <option value="">Any status</option>
          {Object.entries(VERIFICATION).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        {importHref && (
          <Button href={importHref} icon={Upload}>
            Import
          </Button>
        )}
        {canCreate && (
          <Button href={newHref} variant="primary" icon={Plus}>
            New object
          </Button>
        )}
      </div>
      {types.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <Chip active={!type} onClick={() => setType('')}>
            All <span className="text-navy-400">{objects.length}</span>
          </Chip>
          {types.map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(type === t ? '' : t)}>
              <span className="size-2 rounded-full" style={{ background: OBJECT_TYPES[t].color }} />
              {OBJECT_TYPES[t].label} <span className="text-navy-400">{counts[t] || 0}</span>
            </Chip>
          ))}
        </div>
      )}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Cpu}
            title={objects.length === 0 ? emptyTitle || 'No technical objects yet' : 'No objects match your filters'}
            description={
              objects.length === 0
                ? 'Create objects manually, or import approved metadata exports (JSON) with their relationships.'
                : 'Try a different search or clear the filters.'
            }
            action={
              objects.length === 0 && canCreate ? (
                <Button href={newHref} variant="primary" icon={Plus}>
                  Create object
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="border-b border-line bg-canvas/60 text-xs text-navy-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Name</th>
                <th className="px-3 py-2.5 font-medium">Type</th>
                {variant === 'api' && <th className="px-3 py-2.5 font-medium">Endpoint</th>}
                {variant === 'fm' && <th className="px-3 py-2.5 font-medium">Function group</th>}
                {variant === 'table' && <th className="px-3 py-2.5 font-medium">Fields</th>}
                <th className="px-3 py-2.5 font-medium">Applications</th>
                <th className="px-3 py-2.5 font-medium">Links</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-canvas/50">
                  <td className="max-w-[360px] px-5 py-2.5">
                    <Link href={href.object(o.id)} className="font-mono text-[13px] font-medium text-navy-900 hover:text-accent">
                      {o.name}
                    </Link>
                    {o.description && <div className="truncate text-xs text-navy-500">{o.description}</div>}
                  </td>
                  <td className="px-3 py-2.5">
                    <ObjectTypeBadge type={o.type} short />
                  </td>
                  {variant === 'api' && (
                    <td className="max-w-[280px] px-3 py-2.5">
                      {o.api ? (
                        <span className="flex items-center gap-1.5 font-mono text-xs">
                          <span className="rounded bg-navy-900 px-1 py-px text-[10px] font-semibold text-white">{o.api.httpMethod}</span>
                          <span className="truncate text-navy-700">{o.api.endpoint}</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  )}
                  {variant === 'fm' && <td className="px-3 py-2.5 font-mono text-xs text-navy-700">{o.metadata?.functionGroup || '—'}</td>}
                  {variant === 'table' && <td className="px-3 py-2.5 text-navy-700">{o.sapTable?._count?.fields ?? 0}</td>}
                  <td className="px-3 py-2.5 text-xs text-navy-600">{o.applications.map((a) => a.name).join(', ') || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-navy-600">{(o._count?.outgoing || 0) + (o._count?.incoming || 0)}</td>
                  <td className="px-3 py-2.5">
                    <VerificationBadge status={o.status} />
                  </td>
                  <td className="px-3 py-2.5 text-xs text-navy-500">
                    v{o.version} · {formatDate(o.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        active ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-white text-navy-600 hover:border-line-strong'
      )}
    >
      {children}
    </button>
  );
}
