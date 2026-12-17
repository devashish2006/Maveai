import { requireUser } from '@/lib/auth/session';
import { getCatalog, getApplicationsForSelect } from '@/lib/data';
import { can } from '@/lib/permissions';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectCatalog } from '@/components/technical/object-catalog';
import { TechnicalTabs } from '@/components/technical/technical-tabs';

export const metadata = { title: 'Tables' };

const TYPES = ['SAP_TABLE','SAP_STRUCTURE'];

export default async function Page({ searchParams }) {
  const user = await requireUser();
  const { app } = await searchParams;
  const [objects, applications] = await Promise.all([getCatalog(user, { types: TYPES }), getApplicationsForSelect(user)]);
  return (
    <>
      <PageHeader title="Tables" description="SAP tables and structures with fields, data types, keys, table relationships and the objects that use them." />
      <TechnicalTabs active="tables" />
      <ObjectCatalog
        objects={objects}
        types={TYPES}
        applications={applications}
        defaultAppId={typeof app === 'string' ? app : ''}
        canCreate={can(user, 'object.write')}
        createQuery="type=SAP_TABLE"
        variant="table"
        importHref={can(user, 'relationship.import') ? '/technical/import' : undefined}
      />
    </>
  );
}
