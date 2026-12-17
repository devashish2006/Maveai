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
    prisma.functionalSpecification.findMany({ where: { applicationId: app.id }, include: { process: { select: { id: true, name: true } }, document: { select: { id: true, title: true } } }, orderBy: { updatedAt: 'desc' } }),
    prisma.businessProcess.findMany({ where: { applicationId: app.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.document.findMany({
      where: await documentWhere(user, { projectId: project.id, OR: [{ applicationId: app.id }, { applicationId: null }], category: { in: ['FUNCTIONAL_SPEC','BUSINESS_PROCESS'] } }),
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    }),
  ]);
  return (
    <SpecManager
      kind="functional"
      applicationId={app.id}
      specs={specs}
      processes={processes}
      documents={documents}
      canEdit={can(user, 'spec.functional.write')}
      appAssistantHref={`/assistant?app=${app.id}&q=${encodeURIComponent('Summarise the functional specification of this application.')}`}
    />
  );
}
