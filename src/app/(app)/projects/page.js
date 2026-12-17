import Link from 'next/link';
import { FolderKanban } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { getProjects } from '@/lib/data';
import { href } from '@/lib/constants';
import { can } from '@/lib/permissions';
import { Card, EmptyState } from '@/components/ui';
import { PageHeader } from '@/components/shell/page-header';
import { CreateProjectButton } from '@/components/projects/project-forms';

export const metadata = { title: 'Projects' };

export default async function ProjectsPage() {
  const user = await requireUser();
  const projects = await getProjects(user);
  return (
    <>
      <PageHeader
        title="Projects"
        description="Each project groups its applications, processes, technical objects and documentation."
        actions={can(user, 'project.manage') && <CreateProjectButton />}
      />
      {projects.length === 0 ? (
        <Card>
          <EmptyState icon={FolderKanban} title="No projects available" description="Ask an admin to add you to a project." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={href.project(p.key)}>
              <Card className="h-full p-5 transition-shadow hover:shadow-pop">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-accent-soft text-sm font-semibold text-accent">
                    {p.key.slice(0, 2)}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-navy-900">{p.name}</div>
                    <div className="text-xs text-navy-500">{p.key}</div>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-[13px] text-navy-600">{p.description}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {p.applications.map((a) => (
                    <span key={a.id} className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs text-navy-700">
                      {a.name}
                    </span>
                  ))}
                </div>
                <div className="mt-3 text-xs text-navy-500">
                  {p._count.technicalObjects} technical objects · {p._count.documents} documents
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
