import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ListOrdered, BookOpen, FileText, Cpu, Plug, Table2, Info, Sparkles } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds, documentWhere } from '@/lib/access';
import { can } from '@/lib/permissions';
import { href, OBJECT_GROUPS, STEP_TYPES } from '@/lib/constants';
import { Card, CardHeader, CardBody, InfoNote, Button, Badge } from '@/components/ui';
import { PageHeader } from '@/components/shell/page-header';
import { VerificationBadge, ObjectTypeBadge, CategoryBadge, ProcessingBadge } from '@/components/badges';
import { EditableFields } from '@/components/common/editable-fields';
import { ProcessFlowEditor } from '@/components/process/process-flow-editor';
import { ProcessLinksButton, DeleteButton } from '@/components/process/process-actions';

function ObjList({ items, empty }) {
  return items.length === 0 ? (
    <p className="px-5 py-4 text-[13px] text-navy-500">{empty}</p>
  ) : (
    <ul className="divide-y divide-line">
      {items.map((o) => (
        <li key={o.id}>
          <Link href={href.object(o.id)} className="flex items-center justify-between gap-2 px-5 py-2.5 hover:bg-canvas/60">
            <div className="min-w-0">
              <div className="truncate font-mono text-[13px] text-navy-900">{o.name}</div>
              {o.description && <div className="truncate text-xs text-navy-500">{o.description}</div>}
            </div>
            <ObjectTypeBadge type={o.type} short />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function ProcessPage({ params }) {
  const user = await requireUser();
  const { id } = await params;
  const projectIds = await accessibleProjectIds(user);
  const process = await prisma.businessProcess.findFirst({
    where: { id, application: { projectId: { in: projectIds } } },
    include: {
      application: { include: { project: true } },
      steps: { orderBy: { order: 'asc' }, include: { technicalObjects: { select: { id: true, name: true, type: true } } } },
      connections: true,
      technicalObjects: { select: { id: true, name: true, type: true, description: true, status: true }, orderBy: { name: 'asc' } },
      functionalSpecs: { select: { id: true, title: true, status: true, version: true } },
    },
  });
  if (!process) notFound();
  const app = process.application;
  const project = app.project;
  const docWhere = await documentWhere(user, { projectId: project.id });
  const [linkedDocs, allObjects, allDocs] = await Promise.all([
    prisma.document.findMany({ where: { ...docWhere, processes: { some: { id } } }, orderBy: { title: 'asc' } }),
    prisma.technicalObject.findMany({ where: { projectId: project.id }, select: { id: true, name: true, type: true }, orderBy: { name: 'asc' } }),
    prisma.document.findMany({ where: docWhere, select: { id: true, title: true, category: true }, orderBy: { title: 'asc' } }),
  ]);
  const canEdit = can(user, 'process.write');
  const apis = process.technicalObjects.filter((o) => OBJECT_GROUPS.api.includes(o.type));
  const tables = process.technicalObjects.filter((o) => OBJECT_GROUPS.data.includes(o.type));
  const others = process.technicalObjects.filter((o) => !OBJECT_GROUPS.api.includes(o.type) && !OBJECT_GROUPS.data.includes(o.type));

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Business Processes', href: '/processes' },
          { label: `${project.key} › ${app.name}`, href: href.app(project.key, app.slug, 'process') },
          { label: process.name },
        ]}
        title={process.name}
        badges={<VerificationBadge status={process.status} />}
        description={process.purpose}
        actions={
          <>
            <Button href={`/assistant?app=${app.id}&q=${encodeURIComponent(`Explain the "${process.name}" process step by step.`)}`} icon={Sparkles}>
              Explain with AI
            </Button>
            {canEdit && (
              <ProcessLinksButton
                processId={process.id}
                objects={allObjects}
                documents={allDocs}
                linkedObjectIds={process.technicalObjects.map((o) => o.id)}
                linkedDocumentIds={linkedDocs.map((d) => d.id)}
              />
            )}
            {can(user, 'process.delete') && (
              <DeleteButton endpoint={`/api/processes/${process.id}`} confirmText={`Delete process "${process.name}" and all its steps?`} redirectTo="/processes" />
            )}
          </>
        }
      />
      {process.status === 'DEMO' && (
        <InfoNote tone="purple" icon={Info} className="mb-4">
          Demo content — this process skeleton is a placeholder and requires functional-team verification. It does not describe an actual Maventic process.
        </InfoNote>
      )}

      <ProcessFlowEditor process={process} canEdit={canEdit} objects={allObjects} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <EditableFields
            title="Process definition"
            icon="book"
            endpoint={`/api/processes/${process.id}`}
            canEdit={canEdit}
            values={process}
            columns={2}
            fields={[
              { key: 'name', label: 'Name', type: 'text', required: true, hideInView: true },
              { key: 'status', label: 'Verification status', type: 'status' },
              { key: 'purpose', label: 'Business purpose', full: true },
              { key: 'overview', label: 'Process overview', full: true, rows: 4 },
              { key: 'businessUsers', label: 'Business users' },
              { key: 'inputs', label: 'Inputs' },
              { key: 'outputs', label: 'Outputs' },
              { key: 'businessRules', label: 'Business rules' },
              { key: 'validations', label: 'Validations' },
              { key: 'exceptionScenarios', label: 'Exception scenarios' },
            ]}
          />
          <Card>
            <CardHeader title="Step-by-step process" icon={ListOrdered} description="Ordered by step number. Edit steps in the canvas above." />
            {process.steps.length === 0 ? (
              <CardBody>
                <p className="text-[13px] text-navy-500">No steps yet.</p>
              </CardBody>
            ) : (
              <ol className="divide-y divide-line">
                {process.steps.map((s) => (
                  <li key={s.id} className="flex gap-3 px-5 py-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{s.order}</span>
                    <div className="min-w-0 flex-1 text-[13px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-navy-900">{s.title}</span>
                        {s.stepType !== 'TASK' && <Badge tone="gray">{STEP_TYPES[s.stepType]}</Badge>}
                        {s.actor && <span className="text-xs text-navy-500">· {s.actor}</span>}
                      </div>
                      {s.description && <p className="mt-0.5 whitespace-pre-wrap text-navy-600">{s.description}</p>}
                      {(s.inputs || s.outputs) && (
                        <div className="mt-1 text-xs text-navy-500">
                          {s.inputs && <span>In: {s.inputs} </span>}
                          {s.outputs && <span>· Out: {s.outputs}</span>}
                        </div>
                      )}
                      {s.technicalObjects.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {s.technicalObjects.map((o) => (
                            <Link key={o.id} href={href.object(o.id)} className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-accent hover:bg-accent-soft">
                              {o.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Functional documentation" icon={FileText} />
            <ul className="divide-y divide-line">
              {process.functionalSpecs.map((f) => (
                <li key={f.id}>
                  <Link href={`${href.app(project.key, app.slug, 'functional')}#spec-${f.id}`} className="flex items-center justify-between gap-2 px-5 py-2.5 hover:bg-canvas/60">
                    <span className="text-[13px] font-medium text-navy-900">{f.title}</span>
                    <VerificationBadge status={f.status} />
                  </Link>
                </li>
              ))}
              {linkedDocs.map((d) => (
                <li key={d.id}>
                  <Link href={href.document(d.id)} className="flex items-center justify-between gap-2 px-5 py-2.5 hover:bg-canvas/60">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-navy-900">{d.title}</div>
                      <CategoryBadge category={d.category} />
                    </div>
                    <ProcessingBadge status={d.processingStatus} />
                  </Link>
                </li>
              ))}
              {process.functionalSpecs.length === 0 && linkedDocs.length === 0 && (
                <li className="px-5 py-4 text-[13px] text-navy-500">No functional documentation linked yet.</li>
              )}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Related APIs" icon={Plug} />
            <ObjList items={apis} empty="No APIs linked." />
          </Card>
          <Card>
            <CardHeader title="Related tables & structures" icon={Table2} />
            <ObjList items={tables} empty="No tables linked." />
          </Card>
          <Card>
            <CardHeader title="Related technical objects" icon={Cpu} />
            <ObjList items={others} empty="No other technical objects linked." />
          </Card>
        </div>
      </div>
    </>
  );
}
