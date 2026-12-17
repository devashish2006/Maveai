import 'server-only';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds, documentWhere } from '@/lib/access';

// Options for the technical object form.
export async function getObjectFormOptions(user) {
  const ids = await accessibleProjectIds(user);
  const [projects, applications, processes, documents] = await Promise.all([
    prisma.project.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, key: true }, orderBy: { name: 'asc' } }),
    prisma.application.findMany({ where: { projectId: { in: ids } }, select: { id: true, name: true, projectId: true }, orderBy: { name: 'asc' } }),
    prisma.businessProcess.findMany({
      where: { application: { projectId: { in: ids } } },
      select: { id: true, name: true, application: { select: { name: true, projectId: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.document.findMany({ where: await documentWhere(user), select: { id: true, title: true, category: true, projectId: true }, orderBy: { title: 'asc' } }),
  ]);
  return { projects, applications, processes, documents };
}
