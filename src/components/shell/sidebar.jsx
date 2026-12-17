'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import {
  LayoutDashboard, FolderKanban, Workflow, Cpu, Plug, Braces, Table2, Library, Sparkles, Settings, Network,
} from 'lucide-react';

const SECTIONS = [
  {
    label: 'Overview',
    items: [
      { href: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      { href: '/projects', label: 'Projects', icon: FolderKanban },
    ],
  },
  {
    label: 'Knowledge',
    items: [
      { href: '/processes', label: 'Business Processes', icon: Workflow },
      { href: '/technical', label: 'Technical Explorer', icon: Cpu, exclude: ['/technical/graph'] },
      { href: '/technical/graph', label: 'Relationship Graph', icon: Network },
      { href: '/apis', label: 'APIs', icon: Plug },
      { href: '/function-modules', label: 'Function Modules', icon: Braces },
      { href: '/tables', label: 'Tables', icon: Table2 },
      { href: '/library', label: 'Knowledge Library', icon: Library },
    ],
  },
  {
    label: 'Intelligence',
    items: [{ href: '/assistant', label: 'AI Assistant', icon: Sparkles, highlight: true }],
  },
];
const SETTINGS = { href: '/settings', label: 'Settings', icon: Settings };
const ALL = [...SECTIONS.flatMap((s) => s.items), SETTINGS];

function isActive(item, pathname) {
  if (item.exact) return pathname === item.href;
  if (item.exclude?.some((p) => pathname === p || pathname.startsWith(p + '/'))) return false;
  return pathname === item.href || pathname.startsWith(item.href + '/');
}

function NavLink({ item, pathname }) {
  const active = isActive(item, pathname);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={clsx(
        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all',
        active ? 'bg-white text-brand shadow-[0_6px_18px_-8px_rgba(0,0,0,0.45)]' : 'text-white/75 hover:bg-white/10 hover:text-white'
      )}
    >
      {active && <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-orange" />}
      <Icon className={clsx('size-[17px] shrink-0', active ? 'text-brand' : item.highlight ? 'text-orange' : 'text-white/60 group-hover:text-white')} />
      <span className="truncate">{item.label}</span>
      {item.highlight && !active && <span className="ml-auto rounded-full bg-orange/90 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide text-brand-deep">AI</span>}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="bg-brand-gradient fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden text-white lg:flex">
      <div className="brand-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative px-6 pb-5 pt-6">
        <Link href="/" aria-label="Maventic Engineering Intelligence — home" className="block">
          <Image src="/brand/maventic-logo-white.png" alt="Maventic" width={2560} height={379} priority className="h-auto w-[148px]" />
        </Link>
        <div className="mt-3 flex items-center gap-2">
          <span className="brand-bar" />
          <span className="font-display text-[11px] font-medium uppercase tracking-[0.18em] text-white/80">Engineering Intelligence</span>
        </div>
      </div>
      <nav className="nav-scroll relative flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {SECTIONS.map((section) => (
          <div key={section.label}>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">{section.label}</div>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="relative space-y-3 border-t border-white/10 p-3">
        <NavLink item={SETTINGS} pathname={pathname} />
        <div className="rounded-lg bg-white/[0.07] px-3 py-2.5 text-[11px] leading-snug text-white/60">
          <span className="font-semibold text-white/90">MDEW</span> · V1 MVP
          <br />
          SAP knowledge, grounded AI
        </div>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav className="bg-brand-gradient flex items-center gap-1 overflow-x-auto px-3 py-2 lg:hidden">
      <Link href="/" className="mr-2 shrink-0" aria-label="Home">
        <Image src="/brand/maventic-logo-white.png" alt="Maventic" width={2560} height={379} className="h-auto w-[92px]" />
      </Link>
      {ALL.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={clsx(
            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium',
            isActive(item, pathname) ? 'bg-white text-brand' : 'text-white/80 hover:bg-white/10'
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
