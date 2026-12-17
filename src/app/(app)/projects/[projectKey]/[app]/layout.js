import { Sparkles } from 'lucide-react';
import { requireUser } from '@/lib/auth/session';
import { getApplication } from '@/lib/data';
import { href } from '@/lib/constants';
import { PageHeader } from '@/components/shell/page-header';
import { VerificationBadge } from '@/components/badges';
import { SectionNav } from '@/components/app/section-nav';
import { Button } from '@/components/ui';

export default async function ApplicationLayout({ children, params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { project, app } = await getApplication(user, projectKey, slug);
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Projects', href: '/projects' },
          { label: project.key, href: href.project(project.key) },
          { label: app.name },
        ]}
        title={app.name}
        badges={<VerificationBadge status={app.status} />}
        description={app.description}
        actions={
          <Button href={href.app(project.key, app.slug, 'assistant')} icon={Sparkles} variant="primary">
            Ask about {app.name}
          </Button>
        }
      />
      <SectionNav projectKey={project.key} slug={app.slug} />
      {children}
    </>
  );
}
