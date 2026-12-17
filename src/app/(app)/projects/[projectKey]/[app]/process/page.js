import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { getApplication } from '@/lib/data';
import { can } from '@/lib/permissions';
import { ProcessTable } from '@/components/process/process-table';
import { CreateProcessButton } from '@/components/process/create-process';

export default async function AppProcessPage({ params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { app } = await getApplication(user, projectKey, slug);
  const processes = await prisma.businessProcess.findMany({
    where: { applicationId: app.id },
    include: { _count: { select: { steps: true, technicalObjects: true } } },
    orderBy: { name: 'asc' },
  });
  const canWrite = can(user, 'process.write');
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-navy-500">Business processes of {app.name}. Open a process to view and edit its flow.</p>
        {canWrite && <CreateProcessButton applications={[app]} defaultApplicationId={app.id} />}
      </div>
      <ProcessTable processes={processes} showApp={false} />
    </div>
  );
}
