import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import Image from 'next/image';
import { Workflow, Network, Sparkles, FileSearch } from 'lucide-react';
import { LoginForm } from './login-form';

const FEATURES = [
  { icon: Workflow, title: 'Business processes', text: 'Process flows, functional and technical specs in one place.' },
  { icon: Network, title: 'Technical landscape', text: 'UI5 → OData/APIs → ABAP → SAP tables, mapped and verified.' },
  { icon: FileSearch, title: 'Knowledge library', text: 'Specs, code and guides indexed for search and AI.' },
  { icon: Sparkles, title: 'Grounded AI', text: 'Answers with citations from your own project knowledge.' },
];

function BrandPanel() {
  return (
    <div className="bg-brand-gradient relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <div className="brand-grid pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-orange/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full bg-brand-light/40 blur-3xl" />
      <div className="relative">
        <Image src="/brand/maventic-logo-white.png" alt="Maventic" width={2560} height={379} priority className="h-auto w-[190px]" />
      </div>
      <div className="relative max-w-xl">
        <span className="brand-bar" />
        <h2 className="mt-4 text-4xl font-semibold leading-tight xl:text-[44px]">
          Engineering <span className="text-orange">Intelligence</span>
        </h2>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/75">
          Centralised SAP business, functional and technical knowledge — with an AI assistant grounded in your project documentation.
        </p>
        <div className="mt-10 grid gap-3 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm">
              <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 text-orange">
                <Icon className="size-[18px]" />
              </span>
              <div className="mt-3 text-sm font-semibold">{title}</div>
              <div className="mt-1 text-[12.5px] leading-snug text-white/65">{text}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="relative text-xs text-white/50">© {new Date().getFullYear()} Maventic · Internal use only</div>
    </div>
  );
}

export const metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }) {
  const user = await getCurrentUser();
  const { next } = await searchParams;
  const safeNext = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  if (user) redirect(safeNext);
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <BrandPanel />
      <div className="flex items-center justify-center bg-white p-6 sm:p-10">
        <LoginForm next={safeNext} provider={(process.env.AUTH_PROVIDER || 'local').toLowerCase()} />
      </div>
    </div>
  );
}
