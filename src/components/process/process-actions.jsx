'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Link2, Trash2 } from 'lucide-react';
import { Button, Field, ErrorNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { MultiSelect } from '@/components/ui/multi-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { OBJECT_TYPES, DOCUMENT_CATEGORIES } from '@/lib/constants';

export function ProcessLinksButton({ processId, objects, documents, linkedObjectIds, linkedDocumentIds }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [objectIds, setObjectIds] = useState(linkedObjectIds);
  const [documentIds, setDocumentIds] = useState(linkedDocumentIds);
  const s = useSubmit();
  const objOptions = useMemo(() => objects.map((o) => ({ value: o.id, label: o.name, hint: OBJECT_TYPES[o.type]?.short })), [objects]);
  const docOptions = useMemo(() => documents.map((d) => ({ value: d.id, label: d.title, hint: DOCUMENT_CATEGORIES[d.category] })), [documents]);
  return (
    <>
      <Button icon={Link2} onClick={() => { setObjectIds(linkedObjectIds); setDocumentIds(linkedDocumentIds); setOpen(true); }}>
        Manage links
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Related technical objects & documentation"
        description="Link the APIs, function modules, tables, UI5 objects and documents that implement or describe this process."
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              loading={s.loading}
              onClick={() =>
                s.run(async () => {
                  await apiFetch(`/api/processes/${processId}/links`, { method: 'PUT', body: { objectIds, documentIds } });
                  toast('Links updated');
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              Save links
            </Button>
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={`Technical objects (${objectIds.length})`}>
            <MultiSelect options={objOptions} value={objectIds} onChange={setObjectIds} emptyText="No technical objects yet" />
          </Field>
          <Field label={`Documents (${documentIds.length})`}>
            <MultiSelect options={docOptions} value={documentIds} onChange={setDocumentIds} emptyText="No documents yet" />
          </Field>
        </div>
        <ErrorNote className="mt-3">{s.error}</ErrorNote>
      </Modal>
    </>
  );
}

export function DeleteButton({ endpoint, confirmText, redirectTo, label = 'Delete', size = 'md' }) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  return (
    <Button
      variant="danger-ghost"
      size={size}
      icon={Trash2}
      loading={loading}
      onClick={async () => {
        if (!confirm(confirmText)) return;
        setLoading(true);
        try {
          await apiFetch(endpoint, { method: 'DELETE' });
          toast('Deleted');
          if (redirectTo) router.push(redirectTo);
          router.refresh();
        } catch (e) {
          toast(e.message, 'error');
          setLoading(false);
        }
      }}
    >
      {label}
    </Button>
  );
}
