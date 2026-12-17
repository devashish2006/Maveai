import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { can } from '@/lib/permissions';
import { getObjectFormOptions } from '@/lib/form-data';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectForm } from '@/components/technical/object-form';

export const metadata = { title: 'New technical object' };

export default async function NewObjectPage({ searchParams }) {
  const user = await requireUser();
  if (!can(user, 'object.write')) redirect('/technical');
  const { type, app } = await searchParams;
  const options = await getObjectFormOptions(user);
  const appRow = options.applications.find((a) => a.id === app);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Technical Explorer', href: '/technical' }, { label: 'New object' }]} title="New technical object" />
      <ObjectForm
        {...options}
        isAdmin={user.role === 'ADMIN'}
        defaults={{ type, applicationId: appRow?.id, projectId: appRow?.projectId }}
      />
    </>
  );
}
