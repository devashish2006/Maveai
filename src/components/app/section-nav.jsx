'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { APP_SECTIONS, href } from '@/lib/constants';

export function SectionNav({ projectKey, slug }) {
  const pathname = usePathname();
  const base = href.app(projectKey, slug);
  return (
    <div className="mb-6 overflow-x-auto rounded-2xl border border-line bg-white p-1.5 shadow-card">
      <nav className="flex min-w-max gap-1">
        {APP_SECTIONS.map((s) => {
          const url = href.app(projectKey, slug, s.key);
          const active = s.key === 'overview' ? pathname === base : pathname.startsWith(url);
          return (
            <Link
              key={s.key}
              href={url}
              className={clsx(
                'relative rounded-xl px-3.5 py-2 text-[13px] font-medium transition-all',
                active ? 'bg-brand text-white shadow-brand' : 'text-navy-500 hover:bg-accent-soft hover:text-brand'
              )}
            >
              {s.label}
              {active && <span className="absolute inset-x-3 -bottom-0.5 h-[3px] rounded-full bg-orange" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
