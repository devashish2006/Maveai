import { requireUser } from '@/lib/auth/session';
import { can } from '@/lib/permissions';
import { getProjectsForSelect } from '@/lib/data';
import { PageHeader } from '@/components/shell/page-header';
import { TechnicalTabs } from '@/components/technical/technical-tabs';
import { ImportForm } from '@/components/technical/import-form';
import { Card, EmptyState } from '@/components/ui';

export const metadata = { title: 'Import technical metadata' };

export default async function ImportPage() {
  const user = await requireUser();
  const projects = await getProjectsForSelect(user);
  return (
    <>
      <PageHeader
        title="Import technical metadata"
        description="Bulk-import approved exports of technical objects and their relationships as JSON. Import is idempotent: objects are matched by type + name."
      />
      <TechnicalTabs active="import" />
      {can(user, 'relationship.import') ? (
        <ImportForm projects={projects} />
      ) : (
        <Card>
          <EmptyState title="Admins only" description="Only admins can bulk-import objects and relationships. Developers can create objects and suggest relationships manually." />
        </Card>
      )}
    </>
  );
}
