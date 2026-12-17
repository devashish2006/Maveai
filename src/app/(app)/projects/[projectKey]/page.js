import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { getProjectByKey, getApplicationStats } from '@/lib/data';
import { href } from '@/lib/constants';
import { can } from '@/lib/permissions';
import { Card } from '@/components/ui';
import { PageHeader } from '@/components/shell/page-header';
import { VerificationBadge } from '@/components/badges';
import { CreateApplicationButton, EditProjectButton } from '@/components/projects/project-forms';

export async function generateMetadata({ params }) {
  const { projectKey } = await params;
  return { title: projectKey };
}

export default async function ProjectPage({ params }) {
  const user = await requireUser();
  const { projectKey } = await params;
  const project = await getProjectByKey(user, projectKey);
  const stats = await Promise.all(project.applications.map((a) => getApplicationStats(user, a.id)));
  const manage = can(user, 'project.manage');
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Projects', href: '/projects' }, { label: project.key }]}
        title={project.name}
        description={project.description}
        actions={
          manage && (
            <>
              <EditProjectButton project={project} />
              <CreateApplicationButton projectId={project.id} />
            </>
          )
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {project.applications.map((app, i) => (
          <Link key={app.id} href={href.app(project.key, app.slug)} className="group">
            <Card className="h-full p-5 transition-shadow group-hover:shadow-pop">
              <div className="flex items-start justify-between">
                <h3 className="text-base font-semibold text-navy-900">{app.name}</h3>
                <VerificationBadge status={app.status} />
              </div>
              <p className="mt-2 text-[13px] text-navy-600">{app.description}</p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-500">
                <span>{stats[i].processes} processes</span>
                <span>{stats[i].objects} technical objects</span>
                <span>{stats[i].documents} documents</span>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-medium text-accent">
                Open application <ArrowRight className="size-3.5" />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
