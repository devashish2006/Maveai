import Link from 'next/link';
import { Info, Workflow, FileText, Cpu, Plug, Table2, MonitorSmartphone, Server, Share2 } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { getApplication, getApplicationStats } from '@/lib/data';
import { prisma } from '@/lib/prisma';
import { documentWhere } from '@/lib/access';
import { can } from '@/lib/permissions';
import { href } from '@/lib/constants';
import { Card, CardHeader, InfoNote } from '@/components/ui';
import { EditableFields } from '@/components/common/editable-fields';
import { VerificationBadge, ProcessingBadge } from '@/components/badges';
import { formatDate } from '@/lib/format';

export default async function ApplicationOverview({ params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { project, app } = await getApplication(user, projectKey, slug);
  const [stats, processes, docs] = await Promise.all([
    getApplicationStats(user, app.id),
    prisma.businessProcess.findMany({ where: { applicationId: app.id }, orderBy: { name: 'asc' }, include: { _count: { select: { steps: true } } } }),
    prisma.document.findMany({ where: await documentWhere(user, { applicationId: app.id }), orderBy: { createdAt: 'desc' }, take: 5 }),
  ]);
  const sec = (s) => href.app(project.key, app.slug, s);
  const tiles = [
    { label: 'Business processes', n: stats.processes, icon: Workflow, url: sec('process') },
    { label: 'Frontend objects', n: stats.frontend, icon: MonitorSmartphone, url: sec('frontend') },
    { label: 'Backend objects', n: stats.backend, icon: Server, url: sec('backend') },
    { label: 'APIs', n: stats.apis, icon: Plug, url: sec('apis') },
    { label: 'Tables & structures', n: stats.tables, icon: Table2, url: sec('tables') },
    { label: 'Documents', n: stats.documents, icon: FileText, url: sec('documents') },
  ];

  return (
    <div className="space-y-6">
      {app.status === 'DEMO' && (
        <InfoNote tone="purple" icon={Info}>
          This application&apos;s content is <b>demo scaffolding</b>. The functional team must replace and verify it before it is treated as
          authoritative Maventic knowledge. The AI assistant labels demo content accordingly.
        </InfoNote>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => (
          <Link key={t.label} href={t.url}>
            <Card className="p-4 transition-shadow hover:shadow-pop">
              <t.icon className="size-4 text-navy-400" />
              <div className="mt-2 text-xl font-semibold text-navy-900">{t.n}</div>
              <div className="text-xs text-navy-500">{t.label}</div>
            </Card>
          </Link>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <EditableFields
          title="Overview"
          icon="info"
          endpoint={`/api/applications/${app.id}`}
          canEdit={can(user, 'project.manage')}
          values={app}
          fields={[
            { key: 'description', label: 'Description', rows: 3 },
            { key: 'purpose', label: 'Purpose', rows: 3 },
            { key: 'businessProblem', label: 'Business problem', rows: 3 },
            { key: 'users', label: 'Business users', rows: 2 },
            { key: 'status', label: 'Verification status', type: 'status' },
          ]}
        />
        <div className="space-y-6">
          <Card>
            <CardHeader title="Business processes" icon={Workflow} actions={<Link href={sec('process')} className="text-xs font-medium text-accent">Manage →</Link>} />
            <ul className="divide-y divide-line">
              {processes.length === 0 && <li className="px-5 py-4 text-[13px] text-navy-500">No processes yet.</li>}
              {processes.map((p) => (
                <li key={p.id}>
                  <Link href={href.process(p.id)} className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-canvas/60">
                    <div>
                      <div className="text-[13px] font-medium text-navy-900">{p.name}</div>
                      <div className="text-xs text-navy-500">{p._count.steps} steps</div>
                    </div>
                    <VerificationBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Latest documentation" icon={FileText} actions={<Link href={sec('documents')} className="text-xs font-medium text-accent">All →</Link>} />
            <ul className="divide-y divide-line">
              {docs.length === 0 && <li className="px-5 py-4 text-[13px] text-navy-500">No documents uploaded for {app.name} yet.</li>}
              {docs.map((d) => (
                <li key={d.id}>
                  <Link href={href.document(d.id)} className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-canvas/60">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-navy-900">{d.title}</div>
                      <div className="text-xs text-navy-500">{formatDate(d.createdAt)}</div>
                    </div>
                    <ProcessingBadge status={d.processingStatus} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Share2 className="size-4 text-navy-500" /> Technical flow
            </div>
            <p className="mt-1 text-[13px] text-navy-500">
              Trace how {app.name}&apos;s UI5 screens connect through APIs and ABAP objects to SAP tables.
            </p>
            <Link href={sec('relationships')} className="mt-3 inline-block text-xs font-medium text-accent">
              Open relationship graph →
            </Link>
            <span className="mx-2 text-navy-300">·</span>
            <Link href={`/technical?app=${app.id}`} className="text-xs font-medium text-accent">
              <Cpu className="mr-1 inline size-3" />
              Technical catalog
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
