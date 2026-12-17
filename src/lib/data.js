import 'server-only';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds, documentWhere } from '@/lib/access';
import { OBJECT_GROUPS } from '@/lib/constants';

// Read helpers for server components. Every helper takes the current user and
// applies project / confidentiality scoping.

export async function getProjects(user) {
  const ids = await accessibleProjectIds(user);
  return prisma.project.findMany({
    where: { id: { in: ids } },
    orderBy: { name: 'asc' },
    include: {
      applications: { orderBy: { name: 'asc' } },
      _count: { select: { technicalObjects: true, documents: true } },
    },
  });
}

export async function getProjectByKey(user, key) {
  const ids = await accessibleProjectIds(user);
  const project = await prisma.project.findFirst({
    where: { key: { equals: key, mode: 'insensitive' }, id: { in: ids } },
    include: { applications: { orderBy: { name: 'asc' } } },
  });
  if (!project) notFound();
  return project;
}

export async function getApplication(user, projectKey, slug) {
  const project = await getProjectByKey(user, projectKey);
  const app = project.applications.find((a) => a.slug === slug);
  if (!app) notFound();
  return { project, app };
}

export async function getApplicationStats(user, applicationId) {
  const [processes, objects, documents, byType] = await Promise.all([
    prisma.businessProcess.count({ where: { applicationId } }),
    prisma.technicalObject.count({ where: { applications: { some: { id: applicationId } } } }),
    prisma.document.count({ where: await documentWhere(user, { applicationId }) }),
    prisma.technicalObject.groupBy({
      by: ['type'],
      where: { applications: { some: { id: applicationId } } },
      _count: { _all: true },
    }),
  ]);
  const typeCounts = Object.fromEntries(byType.map((r) => [r.type, r._count._all]));
  const group = (g) => OBJECT_GROUPS[g].reduce((n, t) => n + (typeCounts[t] || 0), 0);
  return {
    processes,
    objects,
    documents,
    frontend: group('frontend'),
    backend: group('backend'),
    apis: group('api'),
    tables: group('data'),
  };
}

export async function getDashboard(user) {
  const projectIds = await accessibleProjectIds(user);
  const docWhere = await documentWhere(user);
  const [projects, documents, objects, processes, recentDocs, recentActivity, indexed] = await Promise.all([
    getProjects(user),
    prisma.document.count({ where: docWhere }),
    prisma.technicalObject.count({ where: { projectId: { in: projectIds } } }),
    prisma.businessProcess.count({ where: { application: { projectId: { in: projectIds } } } }),
    prisma.document.findMany({
      where: docWhere,
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: { application: true, uploadedBy: { select: { name: true } } },
    }),
    prisma.activityLog.findMany({
      where: { action: { not: 'LOGIN' } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { user: { select: { name: true } } },
    }),
    prisma.document.count({ where: { ...docWhere, processingStatus: 'INDEXED' } }),
  ]);
  const appStats = {};
  for (const p of projects) {
    for (const a of p.applications) appStats[a.id] = await getApplicationStats(user, a.id);
  }
  return { projects, totals: { documents, objects, processes, indexed }, recentDocs, recentActivity, appStats };
}

export async function getApplicationsForSelect(user) {
  const ids = await accessibleProjectIds(user);
  return prisma.application.findMany({
    where: { projectId: { in: ids } },
    orderBy: [{ project: { name: 'asc' } }, { name: 'asc' }],
    include: { project: { select: { id: true, key: true, name: true } } },
  });
}

export async function getProjectsForSelect(user) {
  const ids = await accessibleProjectIds(user);
  return prisma.project.findMany({ where: { id: { in: ids } }, select: { id: true, key: true, name: true }, orderBy: { name: 'asc' } });
}

export async function getCatalog(user, { types, applicationId } = {}) {
  const ids = await accessibleProjectIds(user);
  return prisma.technicalObject.findMany({
    where: {
      projectId: { in: ids },
      ...(types?.length ? { type: { in: types } } : {}),
      ...(applicationId ? { applications: { some: { id: applicationId } } } : {}),
    },
    select: {
      id: true,
      name: true,
      type: true,
      description: true,
      status: true,
      version: true,
      packageName: true,
      metadata: true,
      updatedAt: true,
      applications: { select: { id: true, name: true } },
      api: { select: { httpMethod: true, endpoint: true } },
      sapTable: { select: { _count: { select: { fields: true } } } },
      _count: { select: { outgoing: true, incoming: true } },
    },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  });
}

export async function getLibrary(user, { applicationId } = {}) {
  const { documentWhere: dw } = await import('@/lib/access');
  const docs = await prisma.document.findMany({
    where: await dw(user, applicationId ? { applicationId } : {}),
    orderBy: { createdAt: 'desc' },
    include: {
      application: { select: { id: true, name: true } },
      uploadedBy: { select: { name: true } },
      versions: { orderBy: { version: 'desc' }, take: 1, select: { fileName: true, fileSize: true } },
    },
  });
  return docs.map(({ versions, ...d }) => ({ ...d, fileName: versions[0]?.fileName, fileSize: versions[0]?.fileSize }));
}

export async function getUploadOptions(user) {
  const { UPLOAD_CATEGORIES } = await import('@/lib/permissions');
  const { DOCUMENT_CATEGORIES } = await import('@/lib/constants');
  const projects = await getProjectsForSelect(user);
  const applications = await prisma.application.findMany({
    where: { projectId: { in: projects.map((p) => p.id) } },
    select: { id: true, name: true, projectId: true },
    orderBy: { name: 'asc' },
  });
  const allowed = UPLOAD_CATEGORIES[user.role];
  return {
    projects,
    applications,
    allowedCategories: allowed === null ? Object.keys(DOCUMENT_CATEGORIES) : allowed,
    maxMb: Number(process.env.MAX_UPLOAD_MB) || 25,
  };
}
