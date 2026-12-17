import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { can } from '@/lib/permissions';
import { accessibleProjectIds } from '@/lib/access';
import { getObjectFormOptions } from '@/lib/form-data';
import { loadObjectDetail } from '@/lib/services/objects';
import { PageHeader } from '@/components/shell/page-header';
import { ObjectForm } from '@/components/technical/object-form';

export default async function EditObjectPage({ params }) {
  const user = await requireUser();
  const { id } = await params;
  if (!can(user, 'object.write')) redirect(`/technical/${id}`);
  const object = await loadObjectDetail(id);
  if (!object || !(await accessibleProjectIds(user)).includes(object.projectId)) notFound();
  const options = await getObjectFormOptions(user);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Technical Explorer', href: '/technical' }, { label: object.name, href: `/technical/${id}` }, { label: 'Edit' }]}
        title={`Edit ${object.name}`}
      />
      <ObjectForm object={object} {...options} isAdmin={user.role === 'ADMIN'} />
    </>
  );
}
