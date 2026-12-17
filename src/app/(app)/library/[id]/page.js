import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FileText, History, Layers, Info, FileCode2, AlertTriangle, Eye, ScanSearch, Sparkles, Lock } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { documentWhere } from '@/lib/access';
import { permissionsFor } from '@/lib/permissions';
import { getUploadOptions } from '@/lib/data';
import { href, OBJECT_TYPES } from '@/lib/constants';
import { formatBytes, formatDateTime } from '@/lib/format';
import { Card, CardHeader, CardBody, DetailRow, Badge, InfoNote, Button } from '@/components/ui';
import { PageHeader } from '@/components/shell/page-header';
import { CategoryBadge, ProcessingBadge, ReviewBadge, ObjectTypeBadge } from '@/components/badges';
import { DocumentActions } from '@/components/library/document-actions';

export default async function DocumentPage({ params, searchParams }) {
  const user = await requireUser();
  const { id } = await params;
  const { page, chunk } = await searchParams;
  const doc = await prisma.document.findFirst({
    where: await documentWhere(user, { id }),
    include: {
      project: true,
      application: true,
      uploadedBy: { select: { name: true } },
      versions: { orderBy: { version: 'desc' }, include: { uploadedBy: { select: { name: true } } } },
      processes: { select: { id: true, name: true } },
      technicalObjects: { select: { id: true, name: true, type: true } },
    },
  });
  if (!doc) notFound();
  const current = doc.versions.find((v) => v.version === doc.currentVersion) || doc.versions[0];
  const pageFilter = Number(page) || null;
  const [chunks, chunkCount, codeFiles, options, processes, objects] = await Promise.all([
    current
      ? prisma.documentChunk.findMany({
          where: { versionId: current.id, ...(pageFilter ? { pageNumber: pageFilter } : {}) },
          orderBy: { chunkIndex: 'asc' },
          take: 60,
          select: { id: true, chunkIndex: true, content: true, sourceName: true, pageNumber: true, lineStart: true, lineEnd: true, sectionHint: true, codeFileId: true },
        })
      : [],
    current ? prisma.documentChunk.count({ where: { versionId: current.id } }) : 0,
    current ? prisma.codeFile.findMany({ where: { versionId: current.id }, select: { id: true, path: true, language: true, lineCount: true, technicalObject: { select: { id: true, name: true, type: true } } } }) : [],
    getUploadOptions(user),
    prisma.businessProcess.findMany({ where: { application: { projectId: doc.projectId } }, select: { id: true, name: true, application: { select: { name: true } } }, orderBy: { name: 'asc' } }),
    prisma.technicalObject.findMany({ where: { projectId: doc.projectId }, select: { id: true, name: true, type: true }, orderBy: { name: 'asc' } }),
  ]);
  const perms = permissionsFor(user);
  const isPdf = current?.fileName?.toLowerCase().endsWith('.pdf');
  const meta = current?.metadata || {};
  const existingByName = Object.fromEntries(objects.map((o) => [o.name.toUpperCase(), o]));
  const detectedRefs = (meta.files || []).flatMap((f) => [
    ...(f.defined || []).map((d) => ({ name: d.name, kind: `defines ${OBJECT_TYPES[d.type]?.short || d.type}`, file: f.path })),
    ...(f.calls || []).map((n) => ({ name: n, kind: 'calls', file: f.path })),
    ...(f.reads || []).map((n) => ({ name: n, kind: 'reads', file: f.path })),
    ...(f.updates || []).map((n) => ({ name: n, kind: 'updates', file: f.path })),
    ...(f.services || []).map((n) => ({ name: n, kind: 'uses service', file: f.path })),
  ]);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Knowledge Library', href: '/library' }, ...(doc.application ? [{ label: doc.application.name, href: href.app(doc.project.key, doc.application.slug, 'documents') }] : []), { label: doc.title }]}
        title={doc.title}
        badges={
          <>
            <CategoryBadge category={doc.category} />
            <ProcessingBadge status={doc.processingStatus} />
            <ReviewBadge status={doc.reviewStatus} />
            {doc.confidentiality === 'RESTRICTED' && (
              <Badge tone="amber">
                <Lock className="size-3" /> Restricted
              </Badge>
            )}
          </>
        }
        description={doc.description}
        actions={
          <>
            {doc.processingStatus === 'INDEXED' && (
              <Button href={`/assistant?project=${doc.projectId}&q=${encodeURIComponent(`Summarize the document "${doc.title}".`)}`} icon={Sparkles}>
                Summarise with AI
              </Button>
            )}
            <DocumentActions
              doc={{
                id: doc.id,
                title: doc.title,
                description: doc.description,
                category: doc.category,
                applicationId: doc.applicationId,
                confidentiality: doc.confidentiality,
                reviewStatus: doc.reviewStatus,
                processingStatus: doc.processingStatus,
                processes: doc.processes,
                technicalObjects: doc.technicalObjects,
              }}
              perms={perms}
              isOwner={doc.uploadedById === user.id}
              applications={options.applications.filter((a) => a.projectId === doc.projectId)}
              processes={processes}
              objects={objects}
              allowedCategories={options.allowedCategories}
            />
          </>
        }
      />

      {doc.processingStatus === 'FAILED' && (
        <InfoNote tone="amber" icon={AlertTriangle} className="mb-4">
          <b>Processing failed:</b> {doc.processingError || 'Unknown error'}. The document is not indexed and is excluded from search and AI answers until processing succeeds.
        </InfoNote>
      )}
      {(doc.processingStatus === 'PENDING' || doc.processingStatus === 'PROCESSING') && (
        <InfoNote className="mb-4">This document is still being processed. It is not yet available to search or AI.</InfoNote>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Preview" icon={Eye} description={current ? `${current.fileName} · ${formatBytes(current.fileSize)}${current.pageCount ? ` · ${current.pageCount} pages` : ''}` : undefined} />
            <CardBody>
              {isPdf ? (
                <iframe title="PDF preview" src={`/api/documents/${doc.id}/file#page=${pageFilter || 1}`} className="h-[640px] w-full rounded-md border border-line" />
              ) : current?.extractedText ? (
                <pre className="max-h-[560px] overflow-auto whitespace-pre-wrap rounded-md border border-line bg-canvas/50 p-4 font-mono text-[12px] leading-relaxed text-navy-800">
                  {current.extractedText.slice(0, 200000)}
                </pre>
              ) : (
                <p className="text-[13px] text-navy-500">No preview available. Download the original file to view it.</p>
              )}
            </CardBody>
          </Card>

          {codeFiles.length > 0 && (
            <Card>
              <CardHeader title={`Source files (${codeFiles.length})`} icon={FileCode2} description="Open a file to view it with line numbers." />
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {codeFiles.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 px-5 py-2">
                    <Link href={href.codeFile(c.id)} className="truncate font-mono text-[12px] text-accent hover:underline">
                      {c.path}
                    </Link>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-navy-500">
                      {c.technicalObject && (
                        <Link href={href.object(c.technicalObject.id)} title="Linked technical object">
                          <ObjectTypeBadge type={c.technicalObject.type} short />
                        </Link>
                      )}
                      {c.language} · {c.lineCount} lines
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader
              title={`Indexed chunks (${chunkCount})`}
              icon={Layers}
              description={pageFilter ? `Showing page ${pageFilter}` : chunkCount > 60 ? 'Showing the first 60 chunks' : 'Each chunk keeps its source file, page and line references.'}
              actions={
                pageFilter ? (
                  <Link href={href.document(doc.id)} className="text-xs font-medium text-accent">
                    Show all
                  </Link>
                ) : null
              }
            />
            {chunks.length === 0 ? (
              <CardBody>
                <p className="text-[13px] text-navy-500">No chunks indexed.</p>
              </CardBody>
            ) : (
              <ul className="divide-y divide-line">
                {chunks.map((c) => (
                  <li key={c.id} id={`chunk-${c.id}`} className={`scroll-mt-20 px-5 py-3 ${chunk === c.id ? 'bg-amber-50' : ''}`}>
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-navy-500">
                      <span className="font-semibold text-navy-700">#{c.chunkIndex + 1}</span>
                      <span className="font-mono">{c.sourceName}</span>
                      {c.pageNumber && <Badge>Page {c.pageNumber}</Badge>}
                      {c.lineStart && (
                        <Badge>
                          Lines {c.lineStart}–{c.lineEnd}
                        </Badge>
                      )}
                      {c.sectionHint && <Badge tone="blue">{c.sectionHint}</Badge>}
                      {c.codeFileId && (
                        <Link href={href.codeFile(c.codeFileId, c.lineStart, c.lineEnd)} className="text-accent hover:underline">
                          open in code viewer
                        </Link>
                      )}
                    </div>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-navy-800">{c.content}</pre>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Metadata" icon={Info} />
            <CardBody>
              <dl>
                <DetailRow label="Project">{doc.project.name}</DetailRow>
                <DetailRow label="Application">{doc.application?.name || 'Project-wide'}</DetailRow>
                <DetailRow label="Uploaded by">{doc.uploadedBy?.name}</DetailRow>
                <DetailRow label="Uploaded">{formatDateTime(doc.createdAt)}</DetailRow>
                <DetailRow label="Version">v{doc.currentVersion}</DetailRow>
                <DetailRow label="File location">
                  <span className="break-all font-mono text-[11px] text-navy-600">
                    {current?.storageBucket}/{current?.storagePath}
                  </span>
                </DetailRow>
                <DetailRow label="Processed">{current?.processedAt ? formatDateTime(current.processedAt) : '—'}</DetailRow>
                <DetailRow label="Embeddings">
                  {current?.embeddingStatus === 'EMBEDDED' ? <Badge tone="green">Embedded</Badge> : <Badge>Not configured — keyword search</Badge>}
                </DetailRow>
                <DetailRow label="Checksum">
                  <span className="font-mono text-[11px] text-navy-500">{current?.checksum?.slice(0, 16)}…</span>
                </DetailRow>
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Version history" icon={History} />
            <ul className="divide-y divide-line">
              {doc.versions.map((v) => (
                <li key={v.id} className="px-5 py-2.5 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-navy-900">
                      v{v.version} {v.version === doc.currentVersion && <Badge tone="blue">current</Badge>}
                    </span>
                    <ProcessingBadge status={v.processingStatus} />
                  </div>
                  <div className="mt-0.5 truncate text-xs text-navy-500">
                    {v.fileName} · {formatBytes(v.fileSize)} · {v.uploadedBy?.name} · {formatDateTime(v.createdAt)}
                  </div>
                  {v.processingError && <div className="mt-0.5 text-xs text-red-600">{v.processingError}</div>}
                  <a href={`/api/documents/${doc.id}/file?version=${v.version}&download=1`} className="text-xs text-accent hover:underline">
                    Download v{v.version}
                  </a>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Linked knowledge" icon={FileText} />
            <CardBody className="space-y-3 text-[13px]">
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Business processes</div>
                {doc.processes.length ? (
                  doc.processes.map((p) => (
                    <Link key={p.id} href={href.process(p.id)} className="block text-accent hover:underline">
                      {p.name}
                    </Link>
                  ))
                ) : (
                  <p className="text-navy-400">None</p>
                )}
              </div>
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Technical objects</div>
                {doc.technicalObjects.length ? (
                  doc.technicalObjects.map((o) => (
                    <Link key={o.id} href={href.object(o.id)} className="block font-mono text-accent hover:underline">
                      {o.name}
                    </Link>
                  ))
                ) : (
                  <p className="text-navy-400">None</p>
                )}
              </div>
            </CardBody>
          </Card>

          {detectedRefs.length > 0 && (
            <Card>
              <CardHeader title="Detected references" icon={ScanSearch} description="Names found in the uploaded code. Not turned into relationships automatically." />
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {detectedRefs.slice(0, 150).map((r, i) => {
                  const existing = existingByName[r.name.toUpperCase()];
                  return (
                    <li key={i} className="flex items-center justify-between gap-2 px-5 py-1.5 text-[12px]">
                      <span className="min-w-0 truncate">
                        <span className="text-navy-500">{r.kind} </span>
                        {existing ? (
                          <Link href={href.object(existing.id)} className="font-mono text-accent hover:underline">
                            {r.name}
                          </Link>
                        ) : (
                          <span className="font-mono text-navy-900">{r.name}</span>
                        )}
                      </span>
                      {!existing && <Badge>not in catalog</Badge>}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
