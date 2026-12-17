import { requireUser } from '@/lib/auth/session';
import { getCatalog, getApplicationsForSelect } from '@/lib/data';
import { can } from '@/lib/permissions';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectCatalog } from '@/components/technical/object-catalog';
import { TechnicalTabs } from '@/components/technical/technical-tabs';

export const metadata = { title: 'APIs' };

const TYPES = ['API','ODATA_SERVICE'];

export default async function Page({ searchParams }) {
  const user = await requireUser();
  const { app } = await searchParams;
  const [objects, applications] = await Promise.all([getCatalog(user, { types: TYPES }), getApplicationsForSelect(user)]);
  return (
    <>
      <PageHeader title="APIs" description="Endpoints and OData services with methods, payloads, calling UI5 applications and backend function modules." />
      <TechnicalTabs active="apis" />
      <ObjectCatalog
        objects={objects}
        types={TYPES}
        applications={applications}
        defaultAppId={typeof app === 'string' ? app : ''}
        canCreate={can(user, 'object.write')}
        createQuery="type=API"
        variant="api"
        importHref={can(user, 'relationship.import') ? '/technical/import' : undefined}
      />
    </>
  );
}
