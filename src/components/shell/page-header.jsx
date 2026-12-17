import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export function PageHeader({ title, description, breadcrumbs, actions, badges }) {
  return (
    <div className="mb-7">
      {breadcrumbs?.length > 0 && (
        <nav className="mb-2 flex flex-wrap items-center gap-1 text-xs text-navy-500">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3 text-navy-400" />}
              {b.href ? (
                <Link href={b.href} className="hover:text-navy-900">
                  {b.label}
                </Link>
              ) : (
                <span className="text-navy-700">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="brand-bar mb-2" />
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-tight text-navy-900">{title}</h1>
            {badges}
          </div>
          {description && <p className="mt-1 max-w-3xl text-[13px] text-navy-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
