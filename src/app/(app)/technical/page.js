import { requireUser } from '@/lib/auth/session';
import { getCatalog, getApplicationsForSelect } from '@/lib/data';
import { can } from '@/lib/permissions';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectCatalog } from '@/components/technical/object-catalog';
import { TechnicalTabs } from '@/components/technical/technical-tabs';

export const metadata = { title: 'Technical Explorer' };

const TYPES = ['UI5_APPLICATION','UI5_VIEW','UI5_CONTROLLER','UI5_MODEL','DATA_PROVIDER','API','ODATA_SERVICE','FUNCTION_MODULE','ABAP_PROGRAM','ABAP_CLASS','BAPI','SAP_TABLE','SAP_STRUCTURE'];

export default async function Page({ searchParams }) {
  const user = await requireUser();
  const { app } = await searchParams;
  const [objects, applications] = await Promise.all([getCatalog(user, { types: TYPES }), getApplicationsForSelect(user)]);
  return (
    <>
      <PageHeader title="Technical Explorer" description="Searchable catalog of function modules, ABAP programs and classes, BAPIs, SAP tables and structures, UI5 objects, APIs and OData services." />
      <TechnicalTabs active="technical" />
      <ObjectCatalog
        objects={objects}
        types={TYPES}
        applications={applications}
        defaultAppId={typeof app === 'string' ? app : ''}
        canCreate={can(user, 'object.write')}
        createQuery=""
        variant="default"
        importHref={can(user, 'relationship.import') ? '/technical/import' : undefined}
      />
    </>
  );
}
