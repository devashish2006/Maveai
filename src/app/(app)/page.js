import Link from 'next/link';
import { FileText, Cpu, Workflow, ArrowRight, Database, CheckCircle2, Activity, FolderKanban, Sparkles, Network, PackageOpen, Truck, AppWindow } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { getDashboard } from '@/lib/data';
import { href, DOCUMENT_CATEGORIES } from '@/lib/constants';
import { Card, CardHeader, CardBody, EmptyState } from '@/components/ui';
import { ProcessingBadge, VerificationBadge } from '@/components/badges';
import { QuickAI } from '@/components/dashboard/quick-ai';
import { formatDate, timeAgo } from '@/lib/format';

export const metadata = { title: 'Dashboard' };

function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4 backdrop-blur-sm transition hover:bg-white/[0.12]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/60">{label}</span>
        <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-orange">
          <Icon className="size-4" />
        </span>
      </div>
      <div className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">{value}</div>
      {hint && <div className="mt-0.5 text-[11.5px] text-white/55">{hint}</div>}
    </div>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const { projects, totals, recentDocs, recentActivity, appStats } = await getDashboard(user);

  return (
    <>
      <section className="bg-brand-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-brand sm:p-8">
        <div className="brand-grid pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-orange/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="brand-bar" />
            <h1 className="mt-3 text-[28px] font-semibold leading-tight sm:text-[32px]">
              Welcome back, <span className="text-orange">{user.name.split(' ')[0]}</span>
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-white/70">
              One place for MDEW business processes, functional and technical specifications, SAP objects, APIs, code and documentation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/assistant" className="inline-flex h-10 items-center gap-2 rounded-full bg-orange px-5 text-[13px] font-semibold text-brand-deep shadow-lg transition hover:bg-orange-hover">
              <Sparkles className="size-4" /> Ask the AI
            </Link>
            <Link href="/technical/graph" className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/20">
              <Network className="size-4" /> Relationship graph
            </Link>
          </div>
        </div>
        <div className="relative mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={FileText} label="Documents" value={totals.documents} hint={`${totals.indexed} indexed for AI & search`} />
          <Stat icon={Cpu} label="Technical objects" value={totals.objects} hint="FMs, APIs, tables, UI5, ABAP" />
          <Stat icon={Workflow} label="Business processes" value={totals.processes} hint="Process flows with steps" />
          <Stat icon={FolderKanban} label="Projects" value={projects.length} hint={`${projects.reduce((n, p) => n + p.applications.length, 0)} applications`} />
        </div>
      </section>

      <div className="mt-6">
        <QuickAI projects={projects} />
      </div>

      {projects.map((project) => (
        <section key={project.id} className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <span className="brand-bar" />
              <h2 className="mt-1.5 text-lg font-semibold text-navy-900">
                <Link href={href.project(project.key)} className="hover:text-accent">
                  {project.name}
                </Link>
              </h2>
              <p className="text-xs text-navy-500">{project.description}</p>
            </div>
            <Link href={href.project(project.key)} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-sm transition hover:border-brand/30">
              Open project <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {project.applications.map((app) => {
              const s = appStats[app.id];
              const AppIcon = /inbound/i.test(app.slug) ? PackageOpen : /outbound/i.test(app.slug) ? Truck : AppWindow;
              return (
                <Link key={app.id} href={href.app(project.key, app.slug)} className="group">
                  <Card className="relative h-full overflow-hidden p-6 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-brand/25 group-hover:shadow-pop">
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand via-brand-light to-orange" />
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-brand transition group-hover:bg-brand group-hover:text-white">
                          <AppIcon className="size-5" />
                        </span>
                        <div>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-navy-400">{project.key}</div>
                        <h3 className="mt-0.5 text-base font-semibold text-navy-900">{app.name}</h3>
                        </div>
                      </div>
                      <VerificationBadge status={app.status} />
                    </div>
                    <p className="mt-2 line-clamp-2 text-[13px] text-navy-600">{app.description}</p>
                    <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {[
                        ['Processes', s.processes],
                        ['Frontend', s.frontend],
                        ['Backend', s.backend],
                        ['APIs', s.apis],
                        ['Tables', s.tables],
                        ['Docs', s.documents],
                      ].map(([label, n]) => (
                        <div key={label} className="rounded-lg border border-line bg-canvas/60 px-2 py-2 text-center">
                          <div className="font-display text-base font-semibold text-brand">{n}</div>
                          <div className="text-[10px] text-navy-500">{label}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-5 flex items-center gap-1 text-xs font-semibold text-brand">
                      Explore {app.name} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Recently uploaded knowledge"
            icon={Database}
            actions={
              <Link href="/library" className="text-xs font-medium text-accent">
                Knowledge library →
              </Link>
            }
          />
          {recentDocs.length === 0 ? (
            <EmptyState
              title="No documents yet"
              description="Upload functional specs, technical specs, ABAP or UI5 exports to start building the knowledge base."
              action={
                <Link href="/library?upload=1" className="text-[13px] font-medium text-accent">
                  Upload knowledge →
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {recentDocs.map((d) => (
                <li key={d.id}>
                  <Link href={href.document(d.id)} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas/60">
                    <FileText className="size-4 shrink-0 text-navy-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-navy-900">{d.title}</div>
                      <div className="truncate text-xs text-navy-500">
                        {DOCUMENT_CATEGORIES[d.category]} · {d.application?.name || 'Project-wide'} · {d.uploadedBy?.name || 'Unknown'} ·{' '}
                        {formatDate(d.createdAt)}
                      </div>
                    </div>
                    <ProcessingBadge status={d.processingStatus} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Recent activity" icon={Activity} />
          <CardBody className="py-2">
            {recentActivity.length === 0 ? (
              <p className="py-4 text-[13px] text-navy-500">No activity yet.</p>
            ) : (
              <ul className="space-y-2.5 py-2">
                {recentActivity.map((a) => (
                  <li key={a.id} className="flex gap-2.5 text-[13px]">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-orange" />
                    <div className="min-w-0">
                      <div className="text-navy-800">{a.summary}</div>
                      <div className="text-[11px] text-navy-400">
                        {a.user?.name || 'System'} · {timeAgo(a.createdAt)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
