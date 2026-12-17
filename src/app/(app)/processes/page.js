import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds } from '@/lib/access';
import { getApplicationsForSelect } from '@/lib/data';
import { can } from '@/lib/permissions';
import { PageHeader } from '@/components/shell/page-header';
import { ProcessTable } from '@/components/process/process-table';
import { CreateProcessButton } from '@/components/process/create-process';

export const metadata = { title: 'Business Processes' };

export default async function ProcessesPage() {
  const user = await requireUser();
  const ids = await accessibleProjectIds(user);
  const [processes, applications] = await Promise.all([
    prisma.businessProcess.findMany({
      where: { application: { projectId: { in: ids } } },
      include: { application: { select: { name: true } }, _count: { select: { steps: true, technicalObjects: true } } },
      orderBy: [{ application: { name: 'asc' } }, { name: 'asc' }],
    }),
    getApplicationsForSelect(user),
  ]);
  return (
    <>
      <PageHeader
        title="Business Processes"
        description="Step-by-step business flows with rules, validations, exceptions and links to the technical objects that implement them."
        actions={can(user, 'process.write') && <CreateProcessButton applications={applications} />}
      />
      <ProcessTable processes={processes} />
    </>
  );
}
