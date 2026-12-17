import { forwardRef } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Loader2, Inbox } from 'lucide-react';

export { clsx as cx };

// ───────── Button ─────────
const BTN_VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hover shadow-sm shadow-brand/20 disabled:bg-accent/50',
  brand: 'bg-orange text-brand-deep hover:bg-orange-hover shadow-sm disabled:bg-orange/50',
  secondary: 'bg-white text-navy-900 border border-line-strong hover:bg-canvas shadow-sm disabled:text-navy-400',
  ghost: 'text-navy-700 hover:bg-navy-900/5 disabled:text-navy-400',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm disabled:bg-red-300',
  'danger-ghost': 'text-red-600 hover:bg-red-50 disabled:text-red-300',
};
const BTN_SIZES = {
  xs: 'h-7 px-2 text-xs gap-1',
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
};

export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', loading = false, icon: Icon, className, children, disabled, href, ...props },
  ref
) {
  const classes = clsx(
    'inline-flex items-center justify-center rounded-lg font-medium transition-all whitespace-nowrap active:scale-[0.98]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed',
    BTN_VARIANTS[variant],
    BTN_SIZES[size],
    className
  );
  const content = (
    <>
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className="size-4 shrink-0" /> : null}
      {children}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button ref={ref} className={classes} disabled={disabled || loading} {...props}>
      {content}
    </button>
  );
});

// ───────── Form controls ─────────
const controlBase =
  'w-full rounded-md border border-line-strong bg-white px-3 text-sm text-navy-900 placeholder:text-navy-400 shadow-sm ' +
  'focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent disabled:bg-canvas disabled:text-navy-500';

export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={clsx(controlBase, 'h-9', className)} {...props} />;
});

export const Textarea = forwardRef(function Textarea({ className, rows = 4, ...props }, ref) {
  return <textarea ref={ref} rows={rows} className={clsx(controlBase, 'py-2 leading-relaxed', className)} {...props} />;
});

export const Select = forwardRef(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={clsx(controlBase, 'h-9 pr-8', className)} {...props}>
      {children}
    </select>
  );
});

export function Field({ label, hint, error, required, children, className }) {
  return (
    <label className={clsx('block space-y-1.5', className)}>
      {label && (
        <span className="block text-[13px] font-medium text-navy-800">
          {label}
          {required && <span className="text-red-500"> *</span>}
        </span>
      )}
      {children}
      {error ? (
        <span className="block text-xs text-red-600">{error}</span>
      ) : hint ? (
        <span className="block text-xs text-navy-500">{hint}</span>
      ) : null}
    </label>
  );
}

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={clsx('inline-flex items-center gap-2 text-sm text-navy-800', className)}>
      <input type="checkbox" className="size-4 rounded border-line-strong text-accent focus:ring-accent/30" {...props} />
      {label}
    </label>
  );
}

// ───────── Badge ─────────
const TONES = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-accent-soft text-brand ring-brand/20',
  orange: 'bg-orange-soft text-amber-800 ring-orange/40',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  purple: 'bg-violet-50 text-violet-700 ring-violet-200',
  navy: 'bg-brand text-white ring-brand',
};

export function Badge({ tone = 'gray', className, children, title }) {
  return (
    <span
      title={title}
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap',
        TONES[tone] || TONES.gray,
        className
      )}
    >
      {children}
    </span>
  );
}

// ───────── Card ─────────
export function Card({ className, children, ...props }) {
  return (
    <div className={clsx('rounded-2xl border border-line bg-white shadow-card', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions, icon: Icon, className }) {
  return (
    <div className={clsx('flex items-start justify-between gap-3 border-b border-line px-5 py-3.5', className)}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          {Icon && (
            <span className="flex size-6 items-center justify-center rounded-md bg-accent-soft text-brand">
              <Icon className="size-3.5" />
            </span>
          )}
          {title}
        </h3>
        {description && <p className="mt-0.5 text-xs text-navy-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, children }) {
  return <div className={clsx('px-5 py-4', className)}>{children}</div>;
}

// ───────── States ─────────
export function Spinner({ className, label }) {
  return (
    <div className={clsx('flex items-center gap-2 text-sm text-navy-500', className)}>
      <Loader2 className="size-4 animate-spin" />
      {label}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div className={clsx('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-soft to-white text-brand ring-1 ring-brand/10">
        <Icon className="size-5" />
      </div>
      <p className="text-sm font-medium text-navy-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-[13px] text-navy-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children, className }) {
  if (!children) return null;
  return (
    <div className={clsx('rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700', className)}>
      {children}
    </div>
  );
}

export function InfoNote({ children, tone = 'blue', className, icon: Icon }) {
  const t = {
    blue: 'border-brand/15 bg-accent-soft text-navy-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    purple: 'border-violet-200 bg-violet-50 text-violet-800',
  }[tone];
  return (
    <div className={clsx('flex items-start gap-2 rounded-md border px-3 py-2 text-[13px]', t, className)}>
      {Icon && <Icon className="mt-0.5 size-4 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// ───────── Tabs (client-side) ─────────
export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={clsx('flex gap-1 border-b border-line', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={clsx(
            '-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
            value === t.value ? 'border-orange text-brand' : 'border-transparent text-navy-500 hover:text-navy-800'
          )}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 rounded bg-canvas px-1.5 text-[11px] text-navy-500">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ───────── Key/value display ─────────
export function DetailRow({ label, children }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-1.5 text-[13px]">
      <dt className="text-navy-500">{label}</dt>
      <dd className="min-w-0 text-navy-900">{children ?? <span className="text-navy-400">—</span>}</dd>
    </div>
  );
}

export function TextBlock({ text, empty = 'Not documented yet.' }) {
  if (!text) return <p className="text-[13px] italic text-navy-400">{empty}</p>;
  return <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-navy-800">{text}</p>;
}
