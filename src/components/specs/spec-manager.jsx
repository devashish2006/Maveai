'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Pencil, Trash2, FileText, Sparkles } from 'lucide-react';
import { Button, Card, CardHeader, CardBody, EmptyState, Field, Input, Textarea, Select, ErrorNote, TextBlock } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { VerificationBadge } from '@/components/badges';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { VERIFICATION, href } from '@/lib/constants';
import { formatDate } from '@/lib/format';

const FIELDS = {
  functional: [
    { key: 'summary', label: 'Summary' },
    { key: 'businessRules', label: 'Business rules' },
    { key: 'validations', label: 'Validations' },
    { key: 'inputs', label: 'Inputs' },
    { key: 'outputs', label: 'Outputs' },
    { key: 'content', label: 'Detailed specification', rows: 8 },
  ],
  technical: [
    { key: 'summary', label: 'Summary' },
    { key: 'architecture', label: 'Architecture' },
    { key: 'implementation', label: 'Implementation details' },
    { key: 'integrations', label: 'Integrations / interfaces' },
    { key: 'errorHandling', label: 'Error handling & logging' },
    { key: 'content', label: 'Detailed specification', rows: 8 },
  ],
};

function emptyForm(kind) {
  const f = { title: '', version: '1.0', status: 'UNVERIFIED', documentId: '' };
  if (kind === 'functional') f.processId = '';
  FIELDS[kind].forEach((x) => (f[x.key] = ''));
  return f;
}

export function SpecManager({ kind, applicationId, specs, canEdit, processes = [], documents = [], appAssistantHref }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState(null); // spec or 'new'
  const [form, setForm] = useState(emptyForm(kind));
  const s = useSubmit();
  const label = kind === 'functional' ? 'functional specification' : 'technical specification';

  function open(spec) {
    if (spec === 'new') setForm(emptyForm(kind));
    else {
      const f = emptyForm(kind);
      Object.keys(f).forEach((k) => (f[k] = spec[k] ?? ''));
      setForm(f);
    }
    s.setError('');
    setEditing(spec);
  }

  function save(e) {
    e.preventDefault();
    const body = { ...form, documentId: form.documentId || null };
    if (kind === 'functional') body.processId = form.processId || null;
    s.run(async () => {
      if (editing === 'new') await apiFetch(`/api/specs/${kind}`, { method: 'POST', body: { ...body, applicationId } });
      else await apiFetch(`/api/specs/${kind}/${editing.id}`, { method: 'PATCH', body });
      toast(editing === 'new' ? 'Specification created' : 'Specification saved');
      setEditing(null);
      router.refresh();
    });
  }

  async function remove(spec) {
    if (!confirm(`Delete "${spec.title}"?`)) return;
    try {
      await apiFetch(`/api/specs/${kind}/${spec.id}`, { method: 'DELETE' });
      toast('Specification deleted');
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-navy-500">
          Structured {label}s. Upload the original documents in Documentation and link them here.
        </p>
        <div className="flex gap-2">
          {appAssistantHref && (
            <Button href={appAssistantHref} icon={Sparkles} size="sm">
              Summarise with AI
            </Button>
          )}
          {canEdit && (
            <Button variant="primary" size="sm" icon={Plus} onClick={() => open('new')}>
              New {kind} spec
            </Button>
          )}
        </div>
      </div>
      {specs.length === 0 ? (
        <Card>
          <EmptyState icon={FileText} title={`No ${label}s yet`} description={`Create a structured ${label} or upload one in Documentation.`} />
        </Card>
      ) : (
        specs.map((spec) => (
          <Card key={spec.id} id={`spec-${spec.id}`} className="scroll-mt-20">
            <CardHeader
              title={spec.title}
              description={`Version ${spec.version} · updated ${formatDate(spec.updatedAt)}${spec.process ? ` · Process: ${spec.process.name}` : ''}`}
              actions={
                <>
                  <VerificationBadge status={spec.status} />
                  {canEdit && (
                    <>
                      <Button size="xs" variant="ghost" icon={Pencil} onClick={() => open(spec)}>
                        Edit
                      </Button>
                      <Button size="xs" variant="danger-ghost" icon={Trash2} onClick={() => remove(spec)}>
                        Delete
                      </Button>
                    </>
                  )}
                </>
              }
            />
            <CardBody className="grid gap-x-8 gap-y-4 md:grid-cols-2">
              {FIELDS[kind].map((f) => (
                <div key={f.key} className={f.key === 'content' || f.key === 'summary' ? 'md:col-span-2' : ''}>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">{f.label}</div>
                  <TextBlock text={spec[f.key]} />
                </div>
              ))}
              {spec.document && (
                <div className="md:col-span-2 text-[13px]">
                  <span className="text-navy-500">Source document: </span>
                  <Link href={href.document(spec.document.id)} className="text-accent hover:underline">
                    {spec.document.title}
                  </Link>
                </div>
              )}
            </CardBody>
          </Card>
        ))
      )}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        size="lg"
        title={editing === 'new' ? `New ${label}` : `Edit ${label}`}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="spec-form" loading={s.loading}>
              Save
            </Button>
          </>
        }
      >
        <form id="spec-form" onSubmit={save} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[1fr_100px_180px]">
            <Field label="Title" required>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </Field>
            <Field label="Version">
              <Input value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {Object.entries(VERIFICATION).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {kind === 'functional' && (
              <Field label="Business process">
                <Select value={form.processId} onChange={(e) => setForm({ ...form, processId: e.target.value })}>
                  <option value="">— None —</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Source document">
              <Select value={form.documentId} onChange={(e) => setForm({ ...form, documentId: e.target.value })}>
                <option value="">— None —</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {FIELDS[kind].map((f) => (
            <Field key={f.key} label={f.label}>
              <Textarea rows={f.rows || 3} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            </Field>
          ))}
          <ErrorNote>{s.error}</ErrorNote>
        </form>
      </Modal>
    </div>
  );
}
