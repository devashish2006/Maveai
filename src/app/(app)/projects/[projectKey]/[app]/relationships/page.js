import { requireUser } from '@/lib/auth/session';
import { getApplication } from '@/lib/data';
import { buildGraph } from '@/lib/services/graph';
import { can } from '@/lib/permissions';
import { RelationshipGraph } from '@/components/technical/relationship-graph';

export default async function AppRelationshipsPage({ params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { project, app } = await getApplication(user, projectKey, slug);
  const data = await buildGraph(user, { applicationId: app.id });
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-navy-500">
        Connectivity of {app.name}: UI5 views → controllers → data providers → APIs / OData → ABAP function modules → BAPIs → SAP tables. Objects from other
        applications appear when directly connected.
      </p>
      <RelationshipGraph
        data={data}
        canEdit={can(user, 'relationship.write')}
        isAdmin={user.role === 'ADMIN'}
        projectId={project.id}
        applicationId={app.id}
        height={700}
        emptyHint={`Link technical objects to ${app.name} and define relationships between them to visualise its technical flow.`}
      />
    </div>
  );
}
