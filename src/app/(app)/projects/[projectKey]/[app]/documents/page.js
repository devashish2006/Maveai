import { requireUser } from '@/lib/auth/session';
import { getApplication, getLibrary, getUploadOptions } from '@/lib/data';
import { can } from '@/lib/permissions';
import { DocumentTable } from '@/components/library/document-table';
import { UploadButton } from '@/components/library/upload-dialog';

export default async function AppDocumentsPage({ params }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { project, app } = await getApplication(user, projectKey, slug);
  const [documents, options] = await Promise.all([getLibrary(user, { applicationId: app.id }), getUploadOptions(user)]);
  return (
    <DocumentTable
      documents={documents}
      showAppFilter={false}
      uploadAction={
        can(user, 'document.upload') &&
        options.allowedCategories.length > 0 && <UploadButton {...options} defaultProjectId={project.id} defaultApplicationId={app.id} />
      }
    />
  );
}
