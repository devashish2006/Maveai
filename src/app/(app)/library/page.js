import { requireUser } from '@/lib/auth/session';
import { getLibrary, getUploadOptions } from '@/lib/data';
import { can } from '@/lib/permissions';
import { embeddingConfig } from '@/lib/ai/embeddings';
import { PageHeader } from '@/components/shell/page-header';
import { DocumentTable } from '@/components/library/document-table';
import { UploadButton } from '@/components/library/upload-dialog';
import { Badge } from '@/components/ui';

export const metadata = { title: 'Knowledge Library' };

export default async function LibraryPage({ searchParams }) {
  const user = await requireUser();
  const { upload } = await searchParams;
  const [documents, options] = await Promise.all([getLibrary(user), getUploadOptions(user)]);
  const emb = embeddingConfig();
  return (
    <>
      <PageHeader
        title="Knowledge Library"
        description="Original files live in Supabase Storage; extracted text and code are chunked with page and line references for search and grounded AI answers."
        badges={<Badge tone={emb.configured ? 'green' : 'gray'}>{emb.configured ? 'Semantic search active' : 'Keyword search (embeddings not configured)'}</Badge>}
      />
      <DocumentTable
        documents={documents}
        applications={options.applications}
        uploadAction={can(user, 'document.upload') && options.allowedCategories.length > 0 && <UploadButton {...options} autoOpen={upload === '1'} />}
      />
    </>
  );
}
