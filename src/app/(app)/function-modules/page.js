import { requireUser } from '@/lib/auth/session';
import { getCatalog, getApplicationsForSelect } from '@/lib/data';
import { can } from '@/lib/permissions';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectCatalog } from '@/components/technical/object-catalog';
import { TechnicalTabs } from '@/components/technical/technical-tabs';

export const metadata = { title: 'Function Modules' };

const TYPES = ['FUNCTION_MODULE','BAPI'];

export default async function Page({ searchParams }) {
  const user = await requireUser();
  const { app } = await searchParams;
  const [objects, applications] = await Promise.all([getCatalog(user, { types: TYPES }), getApplicationsForSelect(user)]);
  return (
    <>
      <PageHeader title="Function Modules" description="ABAP function modules and BAPIs with parameters, exceptions, source code, called objects and tables used." />
      <TechnicalTabs active="function-modules" />
      <ObjectCatalog
        objects={objects}
        types={TYPES}
        applications={applications}
        defaultAppId={typeof app === 'string' ? app : ''}
        canCreate={can(user, 'object.write')}
        createQuery="type=FUNCTION_MODULE"
        variant="fm"
        importHref={can(user, 'relationship.import') ? '/technical/import' : undefined}
      />
    </>
  );
}
