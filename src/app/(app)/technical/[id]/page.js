import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Sparkles, FileCode2, Info, Network, Route, FileText, Workflow, Table2, Plug, Braces, MonitorSmartphone, KeyRound } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { accessibleProjectIds } from '@/lib/access';
import { can } from '@/lib/permissions';
import { loadObjectDetail } from '@/lib/services/objects';
import { buildGraph, traceFlow, traceUpstream } from '@/lib/services/graph';
import { OBJECT_TYPES, OBJECT_GROUPS, href } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { Card, CardHeader, CardBody, Button, Badge, DetailRow, InfoNote, TextBlock } from '@/components/ui';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectTypeBadge, VerificationBadge, CategoryBadge, ProcessingBadge } from '@/components/badges';
import { CodeViewer } from '@/components/code/code-viewer';
import { RelationshipGraph } from '@/components/technical/relationship-graph';
import { VerifyControl, EditObjectButton, RelationshipManager } from '@/components/technical/object-actions';
import { DeleteButton } from '@/components/process/process-actions';

const inGroup = (o, g) => OBJECT_GROUPS[g].includes(o.type);

function ObjLinks({ items, empty = 'None linked yet.' }) {
  if (!items.length) return <p className="text-[13px] text-navy-400">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((o) => (
        <li key={o.id} className="flex items-center justify-between gap-2">
          <Link href={href.object(o.id)} className="truncate font-mono text-[13px] text-accent hover:underline">
            {o.name}
          </Link>
          <ObjectTypeBadge type={o.type} short />
        </li>
      ))}
    </ul>
  );
}

function ParamTable({ title, rows }) {
  if (!rows?.length) return null;
  return (
    <div>
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">{title}</div>
      <table className="w-full text-[12px]">
        <thead className="text-left text-navy-500">
          <tr className="border-b border-line">
            <th className="py-1 pr-3 font-medium">Parameter</th>
            <th className="py-1 pr-3 font-medium">Type</th>
            <th className="py-1 pr-3 font-medium">Optional</th>
            <th className="py-1 font-medium">Description</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.name} className="border-b border-line/60">
              <td className="py-1 pr-3 font-mono text-navy-900">{p.name}</td>
              <td className="py-1 pr-3 font-mono text-navy-700">{p.type || '—'}</td>
              <td className="py-1 pr-3">{p.optional ? 'Yes' : 'No'}</td>
              <td className="py-1 text-navy-700">{p.description || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Payload({ label, text }) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">{label}</div>
      {text ? (
        <pre className="max-h-72 overflow-auto rounded-md bg-navy-900 p-3 font-mono text-[11px] leading-relaxed text-blue-50">{text}</pre>
      ) : (
        <p className="text-[13px] text-navy-400">Not documented.</p>
      )}
    </div>
  );
}

export default async function ObjectPage({ params, searchParams }) {
  const user = await requireUser();
  const { id } = await params;
  const { depth: depthParam } = await searchParams;
  const object = await loadObjectDetail(id);
  if (!object || !(await accessibleProjectIds(user)).includes(object.projectId)) notFound();
  if (user.role !== 'ADMIN') object.documents = object.documents.filter((d) => d.confidentiality === 'INTERNAL' || d.uploadedById === user.id);

  const depth = Math.min(Math.max(Number(depthParam) || 2, 1), 5);
  const [graph, down, up] = await Promise.all([buildGraph(user, { objectId: id, depth }), traceFlow(user, id), traceUpstream(user, id)]);
  const downObjs = down.objects.filter((o) => o.id !== id);
  const objById = Object.fromEntries(down.objects.map((o) => [o.id, o]));

  const t = object.type;
  const meta = object.metadata || {};
  const out = object.outgoing;
  const inc = object.incoming;
  const canWrite = can(user, 'object.write');
  const isAdmin = user.role === 'ADMIN';

  const typeLabel = OBJECT_TYPES[t]?.label;
  const askHref = `/assistant?object=${object.id}&q=${encodeURIComponent(`Explain the ${typeLabel} ${object.name}, its purpose and how it connects to other objects.`)}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Technical Explorer', href: '/technical' },
          { label: typeLabel, href: inGroup(object, 'api') ? '/apis' : inGroup(object, 'data') ? '/tables' : ['FUNCTION_MODULE', 'BAPI'].includes(t) ? '/function-modules' : '/technical' },
          { label: object.name },
        ]}
        title={<span className="font-mono">{object.name}</span>}
        badges={
          <>
            <ObjectTypeBadge type={t} />
            <VerificationBadge status={object.status} />
          </>
        }
        description={object.description}
        actions={
          <>
            <Button href={askHref} icon={Sparkles}>
              Ask AI about this
            </Button>
            {isAdmin && <VerifyControl objectId={object.id} status={object.status} />}
            {canWrite && <EditObjectButton id={object.id} />}
            {can(user, 'object.delete') && (
              <DeleteButton endpoint={`/api/objects/${object.id}`} confirmText={`Delete ${object.name} and all its relationships?`} redirectTo="/technical" />
            )}
          </>
        }
      />
      {object.status === 'SUGGESTED' && (
        <InfoNote tone="amber" className="mb-4">
          This object (or its latest change) was suggested by a non-admin user and is awaiting admin verification.
        </InfoNote>
      )}
      {object.status === 'DEMO' && (
        <InfoNote tone="purple" className="mb-4">
          Demo object — sample data that does not describe a real Maventic implementation.
        </InfoNote>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {/* ── Type-specific details ── */}
          {['FUNCTION_MODULE', 'BAPI'].includes(t) && (
            <Card>
              <CardHeader title="Interface" icon={Braces} description={meta.functionGroup ? `Function group ${meta.functionGroup}${meta.remoteEnabled ? ' · Remote-enabled' : ''}` : undefined} />
              <CardBody className="space-y-4">
                <ParamTable title="Importing" rows={meta.importing} />
                <ParamTable title="Exporting" rows={meta.exporting} />
                <ParamTable title="Changing" rows={meta.changing} />
                <ParamTable title="Tables" rows={meta.tables} />
                {meta.exceptions?.length > 0 && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Exceptions</div>
                    <ul className="space-y-0.5 text-[12px]">
                      {meta.exceptions.map((x) => (
                        <li key={x.name}>
                          <span className="font-mono text-navy-900">{x.name}</span>
                          {x.description && <span className="text-navy-600"> — {x.description}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {!meta.importing?.length && !meta.exporting?.length && !meta.changing?.length && !meta.tables?.length && !meta.exceptions?.length && (
                  <p className="text-[13px] text-navy-400">Parameters not documented yet.</p>
                )}
              </CardBody>
            </Card>
          )}

          {object.api && (
            <Card>
              <CardHeader title="Endpoint" icon={Plug} />
              <CardBody className="space-y-4">
                <div className="flex items-center gap-2 font-mono text-[13px]">
                  <span className="rounded bg-navy-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">{object.api.httpMethod}</span>
                  <span className="break-all text-navy-900">{object.api.endpoint}</span>
                </div>
                <dl>
                  <DetailRow label="Service">{object.api.serviceName}</DetailRow>
                  <DetailRow label="Entity set">{object.api.entitySet}</DetailRow>
                  <DetailRow label="Authentication">{object.api.authentication}</DetailRow>
                </dl>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Payload label="Request payload" text={object.api.requestPayload} />
                  <Payload label="Response payload" text={object.api.responsePayload} />
                </div>
              </CardBody>
            </Card>
          )}

          {object.sapTable && (
            <Card>
              <CardHeader
                title="Fields"
                icon={Table2}
                description={`${object.sapTable.fields.length} fields · ${object.sapTable.isStandard ? 'Standard SAP' : 'Custom'}${object.sapTable.tableClass ? ` · ${object.sapTable.tableClass}` : ''}${object.sapTable.deliveryClass ? ` · delivery class ${object.sapTable.deliveryClass}` : ''}`}
              />
              {object.sapTable.fields.length === 0 ? (
                <CardBody>
                  <p className="text-[13px] text-navy-400">No fields documented yet.</p>
                </CardBody>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-line bg-canvas/60 text-navy-500">
                      <tr>
                        {['Field', 'Key', 'Data element', 'Type', 'Length', 'Description', 'Check table'].map((h) => (
                          <th key={h} className="px-4 py-2 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {object.sapTable.fields.map((f) => (
                        <tr key={f.id}>
                          <td className="px-4 py-1.5 font-mono font-medium text-navy-900">{f.name}</td>
                          <td className="px-4 py-1.5">{f.isKey && <KeyRound className="size-3.5 text-amber-600" />}</td>
                          <td className="px-4 py-1.5 font-mono text-navy-700">{f.dataElement || '—'}</td>
                          <td className="px-4 py-1.5 font-mono text-navy-700">{f.dataType || '—'}</td>
                          <td className="px-4 py-1.5 text-navy-700">
                            {f.length ?? '—'}
                            {f.decimals ? `,${f.decimals}` : ''}
                          </td>
                          <td className="px-4 py-1.5 text-navy-700">{f.description || '—'}</td>
                          <td className="px-4 py-1.5 font-mono text-navy-700">{f.checkTable || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {(object.sourceCode || object.codeFiles.length > 0) && (
            <Card>
              <CardHeader title="Source code" icon={FileCode2} />
              <CardBody className="space-y-3">
                {object.sourceCode && <CodeViewer code={object.sourceCode} fileName={object.name} maxHeight={480} />}
                {object.codeFiles.length > 0 && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Uploaded source files</div>
                    <ul className="space-y-1">
                      {object.codeFiles.map((c) => (
                        <li key={c.id}>
                          <Link href={href.codeFile(c.id)} className="font-mono text-[13px] text-accent hover:underline">
                            {c.path}
                          </Link>{' '}
                          <span className="text-xs text-navy-400">
                            {c.language} · {c.lineCount} lines
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {meta && !['FUNCTION_MODULE', 'BAPI'].includes(t) && Object.keys(meta).length > 0 && (
            <Card>
              <CardHeader title="Metadata" icon={Info} />
              <CardBody>
                <pre className="overflow-auto rounded-md bg-canvas p-3 font-mono text-[11px] text-navy-800">{JSON.stringify(meta, null, 2)}</pre>
              </CardBody>
            </Card>
          )}

          <RelationshipManager object={object} outgoing={out} incoming={inc} canEdit={can(user, 'relationship.write')} isAdmin={isAdmin} userId={user.id} />

          <section id="graph" className="scroll-mt-20 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                <Network className="size-4 text-navy-500" /> Connected objects
              </h2>
              <div className="flex items-center gap-1 text-xs text-navy-500">
                Depth:
                {[1, 2, 3, 4].map((d) => (
                  <Link key={d} href={`?depth=${d}#graph`} className={`rounded px-2 py-0.5 ${d === depth ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-canvas'}`}>
                    {d}
                  </Link>
                ))}
              </div>
            </div>
            <RelationshipGraph data={graph} focusId={object.id} canEdit={can(user, 'relationship.write')} isAdmin={isAdmin} height={480} projectId={object.projectId} />
          </section>

          <Card id="trace">
            <CardHeader title="Data-flow trace" icon={Route} description="Downstream path from this object following outgoing relationships (excluding DESCRIBES)." />
            <CardBody>
              {down.levels.length <= 1 ? (
                <p className="text-[13px] text-navy-400">No downstream relationships.</p>
              ) : (
                <ol className="space-y-2">
                  {down.levels.map((lvl, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent">{i + 1}</span>
                      <div className="flex flex-wrap gap-1.5">
                        {lvl.map((oid) => {
                          const o = objById[oid];
                          if (!o) return null;
                          const via = down.edges.find((e) => e.targetId === oid);
                          return (
                            <Link key={oid} href={href.object(oid)} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1 text-[12px] hover:border-accent">
                              {via && i > 0 && <span className="text-[10px] font-semibold text-accent">{via.type}</span>}
                              <span className="font-mono text-navy-900">{o.name}</span>
                              <span className="text-[10px] text-navy-400">{OBJECT_TYPES[o.type]?.short}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        {/* ── Side column ── */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" icon={Info} />
            <CardBody>
              <dl>
                <DetailRow label="Type">{typeLabel}</DetailRow>
                <DetailRow label="Project">
                  <Link href={href.project(object.project.key)} className="text-accent hover:underline">
                    {object.project.name}
                  </Link>
                </DetailRow>
                <DetailRow label="Applications">
                  {object.applications.length
                    ? object.applications.map((a, i) => (
                        <span key={a.id}>
                          {i > 0 && ', '}
                          <Link href={href.app(object.project.key, a.slug)} className="text-accent hover:underline">
                            {a.name}
                          </Link>
                        </span>
                      ))
                    : null}
                </DetailRow>
                <DetailRow label="Package">{object.packageName && <span className="font-mono">{object.packageName}</span>}</DetailRow>
                <DetailRow label="Version">{object.version}</DetailRow>
                <DetailRow label="Last updated">{formatDateTime(object.updatedAt)}</DetailRow>
                <DetailRow label="Created by">{object.createdBy?.name}</DetailRow>
              </dl>
            </CardBody>
          </Card>

          {/* Context panels per object family */}
          {['FUNCTION_MODULE', 'BAPI', 'ABAP_PROGRAM', 'ABAP_CLASS'].includes(t) && (
            <>
              <Card>
                <CardHeader title="Calls function modules / BAPIs" icon={Braces} />
                <CardBody>
                  <ObjLinks items={out.filter((r) => ['CALLS', 'INVOKES', 'USES'].includes(r.type) && inGroup(r.target, 'backend')).map((r) => r.target)} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Tables read / updated" icon={Table2} />
                <CardBody>
                  {out.filter((r) => inGroup(r.target, 'data')).length === 0 ? (
                    <p className="text-[13px] text-navy-400">None linked yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {out
                        .filter((r) => inGroup(r.target, 'data'))
                        .map((r) => (
                          <li key={r.id} className="flex items-center justify-between">
                            <Link href={href.object(r.target.id)} className="font-mono text-[13px] text-accent hover:underline">
                              {r.target.name}
                            </Link>
                            <Badge tone={r.type === 'UPDATES' ? 'amber' : 'blue'}>{r.type}</Badge>
                          </li>
                        ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Exposed via APIs" icon={Plug} />
                <CardBody>
                  <ObjLinks items={up.objects.filter((o) => inGroup(o, 'api'))} />
                </CardBody>
              </Card>
            </>
          )}

          {inGroup(object, 'api') && (
            <>
              <Card>
                <CardHeader title="Calling UI5 applications" icon={MonitorSmartphone} />
                <CardBody>
                  <ObjLinks items={up.objects.filter((o) => inGroup(o, 'frontend'))} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Backend function modules" icon={Braces} />
                <CardBody>
                  <ObjLinks items={downObjs.filter((o) => inGroup(o, 'backend'))} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Related tables" icon={Table2} />
                <CardBody>
                  <ObjLinks items={downObjs.filter((o) => inGroup(o, 'data'))} />
                </CardBody>
              </Card>
            </>
          )}

          {inGroup(object, 'data') && (
            <>
              <Card>
                <CardHeader title="Related function modules" icon={Braces} description="Objects that read or update this table" />
                <CardBody>
                  <ObjLinks items={inc.filter((r) => inGroup(r.source, 'backend')).map((r) => ({ ...r.source }))} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Table relationships" icon={Table2} />
                <CardBody className="space-y-2">
                  <ObjLinks items={[...out.filter((r) => inGroup(r.target, 'data')).map((r) => r.target), ...inc.filter((r) => inGroup(r.source, 'data')).map((r) => r.source)]} empty="No table-to-table relationships." />
                  {object.sapTable?.fields.some((f) => f.checkTable) && (
                    <div className="text-xs text-navy-500">
                      Check tables:{' '}
                      {[...new Set(object.sapTable.fields.filter((f) => f.checkTable).map((f) => f.checkTable))].map((c) => (
                        <span key={c} className="mr-1 font-mono text-navy-700">
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Related APIs & UI5 apps" icon={Plug} />
                <CardBody>
                  <ObjLinks items={up.objects.filter((o) => inGroup(o, 'api') || o.type === 'UI5_APPLICATION')} />
                </CardBody>
              </Card>
            </>
          )}

          {inGroup(object, 'frontend') && (
            <>
              <Card>
                <CardHeader title="UI5 components" icon={MonitorSmartphone} description="Views, controllers, models and data providers" />
                <CardBody>
                  <ObjLinks
                    items={[
                      ...inc.filter((r) => inGroup(r.source, 'frontend')).map((r) => r.source),
                      ...out.filter((r) => inGroup(r.target, 'frontend')).map((r) => r.target),
                    ].filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i)}
                  />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="API connections" icon={Plug} />
                <CardBody>
                  <ObjLinks items={downObjs.filter((o) => inGroup(o, 'api'))} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Related backend objects" icon={Braces} />
                <CardBody>
                  <ObjLinks items={downObjs.filter((o) => inGroup(o, 'backend') || inGroup(o, 'data'))} />
                </CardBody>
              </Card>
            </>
          )}

          <Card>
            <CardHeader title="Business processes" icon={Workflow} />
            <CardBody>
              {object.processes.length === 0 ? (
                <p className="text-[13px] text-navy-400">Not linked to a process.</p>
              ) : (
                <ul className="space-y-1.5">
                  {object.processes.map((p) => (
                    <li key={p.id}>
                      <Link href={href.process(p.id)} className="text-[13px] text-accent hover:underline">
                        {p.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Documentation" icon={FileText} />
            <CardBody>
              {object.documents.length === 0 ? (
                <p className="text-[13px] text-navy-400">No documents linked.</p>
              ) : (
                <ul className="space-y-2">
                  {object.documents.map((d) => (
                    <li key={d.id}>
                      <Link href={href.document(d.id)} className="text-[13px] text-accent hover:underline">
                        {d.title}
                      </Link>
                      <div className="mt-0.5 flex gap-1">
                        <CategoryBadge category={d.category} />
                        <ProcessingBadge status={d.processingStatus} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
