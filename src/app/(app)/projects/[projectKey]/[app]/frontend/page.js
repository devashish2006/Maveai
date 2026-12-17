import { requireUser } from '@/lib/auth/session';
import { getApplication, getCatalog } from '@/lib/data';
import { can } from '@/lib/permissions';
import { OBJECT_GROUPS } from '@/lib/constants';
import { ObjectCatalog } from '@/components/technical/object-catalog';

const TYPES = OBJECT_GROUPS.frontend;

export default async function Page({ params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { app } = await getApplication(user, projectKey, slug);
  const objects = await getCatalog(user, { types: TYPES, applicationId: app.id });
  return (
    <ObjectCatalog
      objects={objects}
      types={TYPES}
      showAppFilter={false}
      canCreate={can(user, 'object.write')}
      createQuery={`type=${TYPES[0]}&app=${app.id}`}
      variant="default"
      emptyTitle={`No frontend (UI5) objects linked to ${app.name} yet`}
    />
  );
}
