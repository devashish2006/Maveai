import Link from 'next/link';
import { Search, FolderKanban, AppWindow, Workflow, Cpu, FileText, FileCode2, Layers } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { globalSearch } from '@/lib/search';
import { Card, CardHeader, EmptyState, Badge } from '@/components/ui';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectTypeBadge } from '@/components/badges';

export const metadata = { title: 'Search' };

const GROUPS = [
  ['objects', 'Technical objects', Cpu],
  ['processes', 'Business processes', Workflow],
  ['documents', 'Documents', FileText],
  ['chunks', 'Document & code content', Layers],
  ['code', 'Source files', FileCode2],
  ['applications', 'Applications', AppWindow],
  ['projects', 'Projects', FolderKanban],
];

export default async function SearchPage({ searchParams }) {
  const user = await requireUser();
  const { q = '' } = await searchParams;
  const result = typeof q === 'string' && q.trim().length >= 2 ? await globalSearch(user, q, 15) : null;
  const total = result ? Object.values(result.groups).reduce((n, g) => n + g.length, 0) : 0;
  return (
    <>
      <PageHeader
        title={result ? `Results for “${result.query}”` : 'Search'}
        description={result ? `${total} results · content search: ${result.mode === 'semantic' ? 'semantic + full-text' : 'keyword / full-text'}` : 'Use the search bar above (Ctrl K).'}
      />
      <form action="/search" className="mb-6 flex max-w-xl gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" />
          <input name="q" defaultValue={q} className="h-10 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-sm shadow-sm focus:border-accent focus:outline-none" placeholder="Search everything…" />
        </div>
        <button className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">Search</button>
      </form>
      {result && total === 0 && (
        <Card>
          <EmptyState icon={Search} title="Nothing found" description="Try a different term, an object name (e.g. a function module or table), or an endpoint path." />
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {result &&
          GROUPS.filter(([k]) => result.groups[k]?.length).map(([key, label, Icon]) => (
            <Card key={key}>
              <CardHeader title={`${label} (${result.groups[key].length})`} icon={Icon} />
              <ul className="divide-y divide-line">
                {result.groups[key].map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="block px-5 py-2.5 hover:bg-canvas/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`truncate text-[13px] font-medium text-navy-900 ${key === 'objects' || key === 'code' ? 'font-mono' : ''}`}>{item.title}</span>
                        {item.type ? <ObjectTypeBadge type={item.type} short /> : item.badge && <Badge>{item.badge}</Badge>}
                      </div>
                      {item.subtitle && <div className="mt-0.5 line-clamp-2 text-xs text-navy-500">{item.subtitle}</div>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
      </div>
    </>
  );
}
