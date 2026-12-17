import { requireUser } from '@/lib/auth/session';
import { buildGraph } from '@/lib/services/graph';
import { getApplicationsForSelect, getProjectsForSelect } from '@/lib/data';
import { getAccessibleApplication } from '@/lib/access';
import { can } from '@/lib/permissions';
import { PageHeader } from '@/components/shell/page-header';
import { TechnicalTabs } from '@/components/technical/technical-tabs';
import { RelationshipGraph } from '@/components/technical/relationship-graph';
import { AppFilter } from '@/components/technical/app-filter';

export const metadata = { title: 'Relationship Graph' };

export default async function GraphPage({ searchParams }) {
  const user = await requireUser();
  const { app } = await searchParams;
  const [applications, projects] = await Promise.all([getApplicationsForSelect(user), getProjectsForSelect(user)]);
  let applicationId;
  if (typeof app === 'string' && app) {
    await getAccessibleApplication(user, app);
    applicationId = app;
  }
  const data = await buildGraph(user, { applicationId });
  return (
    <>
      <PageHeader
        title="Technical Relationship Explorer"
        description="Trace the data flow from UI5 screens through OData/APIs and ABAP logic to SAP tables. The AI proposes relationships from the documents and code; admins accept, edit or reject them."
        actions={<AppFilter applications={applications} value={applicationId || ''} />}
      />
      <TechnicalTabs active="graph" />
      <RelationshipGraph
        data={data}
        canEdit={can(user, 'relationship.write')}
        isAdmin={user.role === 'ADMIN'}
        projectId={(applicationId && applications.find((a) => a.id === applicationId)?.projectId) || projects[0]?.id}
        applicationId={applicationId}
        height={740}
      />
    </>
  );
}
