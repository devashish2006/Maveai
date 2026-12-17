import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { documentWhere } from '@/lib/access';
import { href } from '@/lib/constants';
import { PageHeader } from '@/components/shell/page-header';
import { CodeViewer } from '@/components/code/code-viewer';
import { ObjectTypeBadge } from '@/components/badges';
import { Button } from '@/components/ui';
import { Sparkles } from 'lucide-react';

export default async function CodeFilePage({ params }) {
  const user = await requireUser();
  const { id } = await params;
  const file = await prisma.codeFile.findUnique({
    where: { id },
    include: { document: { select: { id: true, title: true, projectId: true } }, technicalObject: { select: { id: true, name: true, type: true } } },
  });
  if (!file) notFound();
  // Code files inherit the permissions of their parent document.
  const allowed = await prisma.document.count({ where: await documentWhere(user, { id: file.documentId }) });
  if (!allowed) notFound();
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Knowledge Library', href: '/library' }, { label: file.document.title, href: href.document(file.document.id) }, { label: file.path.split('/').pop() }]}
        title={<span className="font-mono text-lg">{file.path}</span>}
        badges={file.technicalObject && (
          <Link href={href.object(file.technicalObject.id)} className="flex items-center gap-1.5 text-xs text-accent">
            <ObjectTypeBadge type={file.technicalObject.type} short /> {file.technicalObject.name}
          </Link>
        )}
        description={`${file.language} · ${file.lineCount} lines`}
        actions={
          file.technicalObject && (
            <Button href={`/assistant?object=${file.technicalObject.id}&q=${encodeURIComponent(`Explain the code of ${file.technicalObject.name}.`)}`} icon={Sparkles}>
              Explain with AI
            </Button>
          )
        }
      />
      <CodeViewer code={file.content} language={file.language} fileName={file.path} maxHeight={1200} />
    </>
  );
}
