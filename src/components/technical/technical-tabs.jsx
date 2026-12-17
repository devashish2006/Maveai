import Link from 'next/link';
import clsx from 'clsx';

const TABS = [
  { key: 'technical', label: 'All objects', href: '/technical' },
  { key: 'apis', label: 'APIs', href: '/apis' },
  { key: 'function-modules', label: 'Function Modules', href: '/function-modules' },
  { key: 'tables', label: 'Tables', href: '/tables' },
  { key: 'graph', label: 'Relationship Graph', href: '/technical/graph' },
  { key: 'import', label: 'Import', href: '/technical/import' },
];

export function TechnicalTabs({ active }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={clsx(
            '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium',
            active === t.key ? 'border-accent text-navy-900' : 'border-transparent text-navy-500 hover:text-navy-900'
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
