import 'server-only';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds, documentWhere } from '@/lib/access';
import { searchChunks } from '@/lib/ai/retrieval';
import { OBJECT_TYPES, DOCUMENT_CATEGORIES, href } from '@/lib/constants';

const ci = (q) => ({ contains: q, mode: 'insensitive' });

// Grouped global search across every knowledge type, scoped to the user's permissions.
export async function globalSearch(user, q, limit = 8) {
  const query = q.trim().slice(0, 200);
  if (query.length < 2) return { groups: {} };
  const projectIds = await accessibleProjectIds(user);
  const docWhere = await documentWhere(user);

  const [projects, applications, processes, steps, objects, documents, codeFiles, chunkRes] = await Promise.all([
    prisma.project.findMany({ where: { id: { in: projectIds }, OR: [{ name: ci(query) }, { key: ci(query) }, { description: ci(query) }] }, take: limit }),
    prisma.application.findMany({
      where: { projectId: { in: projectIds }, OR: [{ name: ci(query) }, { description: ci(query) }, { purpose: ci(query) }] },
      include: { project: { select: { key: true } } },
      take: limit,
    }),
    prisma.businessProcess.findMany({
      where: { application: { projectId: { in: projectIds } }, OR: ['name', 'purpose', 'overview', 'businessRules', 'validations'].map((f) => ({ [f]: ci(query) })) },
      include: { application: { select: { name: true } } },
      take: limit,
    }),
    prisma.processStep.findMany({
      where: { process: { application: { projectId: { in: projectIds } } }, OR: [{ title: ci(query) }, { description: ci(query) }] },
      include: { process: { select: { id: true, name: true } } },
      take: limit,
    }),
    prisma.technicalObject.findMany({
      where: {
        projectId: { in: projectIds },
        OR: [{ name: ci(query) }, { description: ci(query) }, { packageName: ci(query) }, { api: { endpoint: ci(query) } }, { sapTable: { fields: { some: { name: { equals: query, mode: 'insensitive' } } } } }],
      },
      include: { api: { select: { endpoint: true, httpMethod: true } } },
      orderBy: { name: 'asc' },
      take: limit * 2,
    }),
    prisma.document.findMany({ where: { ...docWhere, OR: [{ title: ci(query) }, { description: ci(query) }] }, take: limit }),
    prisma.codeFile.findMany({
      where: { document: docWhere, OR: [{ path: ci(query) }, { content: ci(query) }] },
      select: { id: true, path: true, language: true, content: true, document: { select: { title: true } } },
      take: limit,
    }),
    searchChunks(user, query, { limit }),
  ]);

  const procItems = [
    ...processes.map((p) => ({ id: p.id, title: p.name, subtitle: `${p.application.name} · ${p.purpose || p.overview || ''}`.slice(0, 160), href: href.process(p.id), badge: 'Process' })),
    ...steps
      .filter((s) => !processes.some((p) => p.id === s.process.id))
      .map((s) => ({ id: `step-${s.id}`, title: s.title, subtitle: `Step in ${s.process.name}`, href: href.process(s.process.id), badge: 'Step' })),
  ];

  const lineOf = (content) => {
    const idx = content.toLowerCase().indexOf(query.toLowerCase());
    if (idx < 0) return null;
    const line = content.slice(0, idx).split('\n').length;
    const text = content.split('\n')[line - 1]?.trim().slice(0, 140);
    return { line, text };
  };

  return {
    query,
    groups: {
      projects: projects.map((p) => ({ id: p.id, title: p.name, subtitle: p.description?.slice(0, 140), href: href.project(p.key), badge: p.key })),
      applications: applications.map((a) => ({ id: a.id, title: a.name, subtitle: a.description?.slice(0, 140), href: href.app(a.project.key, a.slug), badge: a.project.key })),
      processes: procItems.slice(0, limit),
      objects: objects.slice(0, limit * 2).map((o) => ({
        id: o.id,
        title: o.name,
        subtitle: o.api ? `${o.api.httpMethod} ${o.api.endpoint}` : o.description?.slice(0, 140),
        href: href.object(o.id),
        badge: OBJECT_TYPES[o.type]?.label,
        type: o.type,
      })),
      documents: documents.map((d) => ({ id: d.id, title: d.title, subtitle: d.description?.slice(0, 140), href: href.document(d.id), badge: DOCUMENT_CATEGORIES[d.category] })),
      code: codeFiles.map((c) => {
        const hit = lineOf(c.content);
        return {
          id: c.id,
          title: c.path.split('/').pop(),
          subtitle: hit ? `L${hit.line}: ${hit.text}` : c.document.title,
          href: href.codeFile(c.id, hit?.line),
          badge: c.language,
        };
      }),
      chunks: chunkRes.chunks.map((c) => ({
        id: c.id,
        title: c.title,
        subtitle: c.content.replace(/\s+/g, ' ').slice(0, 160),
        href: c.codeFileId ? href.codeFile(c.codeFileId, c.lineStart, c.lineEnd) : href.document(c.documentId, { page: c.pageNumber, chunk: c.id }),
        badge: c.pageNumber ? `p. ${c.pageNumber}` : c.lineStart ? `L${c.lineStart}–${c.lineEnd}` : undefined,
      })),
    },
    mode: chunkRes.mode,
  };
}
