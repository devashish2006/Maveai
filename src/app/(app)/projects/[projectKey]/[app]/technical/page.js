import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { getApplication } from '@/lib/data';
import { documentWhere } from '@/lib/access';
import { can } from '@/lib/permissions';
import { SpecManager } from '@/components/specs/spec-manager';

export default async function SpecPage({ params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { project, app } = await getApplication(user, projectKey, slug);
  const [specs, processes, documents] = await Promise.all([
    prisma.technicalSpecification.findMany({ where: { applicationId: app.id }, include: { document: { select: { id: true, title: true } } }, orderBy: { updatedAt: 'desc' } }),
    prisma.businessProcess.findMany({ where: { applicationId: app.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.document.findMany({
      where: await documentWhere(user, { projectId: project.id, OR: [{ applicationId: app.id }, { applicationId: null }], category: { in: ['TECHNICAL_SPEC','ARCHITECTURE','API_DOCUMENTATION'] } }),
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    }),
  ]);
  return (
    <SpecManager
      kind="technical"
      applicationId={app.id}
      specs={specs}
      processes={processes}
      documents={documents}
      canEdit={can(user, 'spec.technical.write')}
      appAssistantHref={`/assistant?app=${app.id}&q=${encodeURIComponent('Summarise the technical specification and architecture of this application.')}`}
    />
  );
}
