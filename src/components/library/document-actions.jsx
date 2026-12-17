'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, RefreshCw, Trash2, Download, FilePlus2 } from 'lucide-react';
import { Button, Field, Input, Textarea, Select, ErrorNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { MultiSelect } from '@/components/ui/multi-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { DOCUMENT_CATEGORIES, REVIEW_STATUS, OBJECT_TYPES, ACCEPTED_EXTENSIONS } from '@/lib/constants';

export function DocumentActions({ doc, perms, isOwner, applications, processes, objects, allowedCategories }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const fileRef = useRef(null);
  const canEdit = perms['document.edit'] && (perms['document.review'] || isOwner);

  async function reprocess() {
    setBusy('reprocess');
    try {
      const r = await apiFetch(`/api/documents/${doc.id}/reprocess`, { method: 'POST' });
      toast(r.status === 'INDEXED' ? 'Document re-indexed' : `Processing failed: ${r.error}`, r.status === 'INDEXED' ? 'success' : 'error');
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function uploadVersion(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('version');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await apiFetch(`/api/documents/${doc.id}/versions`, { method: 'POST', body: fd });
      toast(r.status === 'INDEXED' ? `Version ${r.version} uploaded and indexed` : `Version ${r.version} uploaded but processing failed: ${r.error}`, r.status === 'INDEXED' ? 'success' : 'error');
      router.refresh();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function remove() {
    if (!confirm(`Delete "${doc.title}", all its versions and stored files?`)) return;
    setBusy('delete');
    try {
      await apiFetch(`/api/documents/${doc.id}`, { method: 'DELETE' });
      toast('Document deleted');
      router.push('/library');
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
      setBusy('');
    }
  }

  return (
    <>
      <a
        href={`/api/documents/${doc.id}/file?download=1`}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium text-navy-900 shadow-sm hover:bg-canvas"
      >
        <Download className="size-4" /> Download
      </a>
      {perms['document.reprocess'] && (canEdit || perms['document.review']) && (
        <Button icon={RefreshCw} onClick={reprocess} loading={busy === 'reprocess'}>
          {doc.processingStatus === 'FAILED' ? 'Retry processing' : 'Re-process'}
        </Button>
      )}
      {perms['document.upload'] && canEdit && (
        <>
          <Button icon={FilePlus2} onClick={() => fileRef.current?.click()} loading={busy === 'version'}>
            New version
          </Button>
          <input ref={fileRef} type="file" className="hidden" accept={ACCEPTED_EXTENSIONS.join(',')} onChange={uploadVersion} />
        </>
      )}
      {canEdit && (
        <Button icon={Pencil} onClick={() => setEditOpen(true)}>
          Edit metadata
        </Button>
      )}
      {perms['document.delete'] && (
        <Button variant="danger-ghost" icon={Trash2} onClick={remove} loading={busy === 'delete'}>
          Delete
        </Button>
      )}
      {editOpen && (
        <EditMetadata
          doc={doc}
          perms={perms}
          applications={applications}
          processes={processes}
          objects={objects}
          allowedCategories={allowedCategories}
          onClose={() => setEditOpen(false)}
        />
      )}
    </>
  );
}

function EditMetadata({ doc, perms, applications, processes, objects, allowedCategories, onClose }) {
  const router = useRouter();
  const { toast } = useToast();
  const s = useSubmit();
  const [form, setForm] = useState({
    title: doc.title,
    description: doc.description || '',
    category: doc.category,
    applicationId: doc.applicationId || '',
    confidentiality: doc.confidentiality,
    reviewStatus: doc.reviewStatus,
    processIds: doc.processes.map((p) => p.id),
    objectIds: doc.technicalObjects.map((o) => o.id),
  });
  const procOptions = useMemo(() => processes.map((p) => ({ value: p.id, label: p.name, hint: p.application.name })), [processes]);
  const objOptions = useMemo(() => objects.map((o) => ({ value: o.id, label: o.name, hint: OBJECT_TYPES[o.type]?.short })), [objects]);
  const categories = allowedCategories.includes(doc.category) ? allowedCategories : [doc.category, ...allowedCategories];

  function save() {
    s.run(async () => {
      const body = { ...form, applicationId: form.applicationId || null };
      if (!perms['document.review']) delete body.reviewStatus;
      await apiFetch(`/api/documents/${doc.id}`, { method: 'PATCH', body });
      toast('Metadata saved');
      onClose();
      router.refresh();
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Edit document metadata"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} loading={s.loading}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" required className="md:col-span-2">
          <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Description" className="md:col-span-2">
          <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label="Category">
          <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {DOCUMENT_CATEGORIES[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Application">
          <Select value={form.applicationId} onChange={(e) => setForm({ ...form, applicationId: e.target.value })}>
            <option value="">Project-wide</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Visibility">
          <Select value={form.confidentiality} onChange={(e) => setForm({ ...form, confidentiality: e.target.value })}>
            <option value="INTERNAL">Internal — all project members</option>
            <option value="RESTRICTED">Restricted — admins and uploader</option>
          </Select>
        </Field>
        {perms['document.review'] && (
          <Field label="Review status">
            <Select value={form.reviewStatus} onChange={(e) => setForm({ ...form, reviewStatus: e.target.value })}>
              {Object.entries(REVIEW_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Business processes">
          <MultiSelect options={procOptions} value={form.processIds} onChange={(v) => setForm({ ...form, processIds: v })} emptyText="No processes" />
        </Field>
        <Field label="Technical objects described">
          <MultiSelect options={objOptions} value={form.objectIds} onChange={(v) => setForm({ ...form, objectIds: v })} emptyText="No objects" />
        </Field>
      </div>
      <ErrorNote className="mt-3">{s.error}</ErrorNote>
    </Modal>
  );
}
