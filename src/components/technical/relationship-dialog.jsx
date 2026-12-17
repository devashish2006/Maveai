'use client';

import { useEffect, useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import clsx from 'clsx';
import { Button, Field, Select, Textarea, ErrorNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { ObjectTypeBadge } from '@/components/badges';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { RELATIONSHIP_TYPES, RELATIONSHIP_TYPE_KEYS, VERIFICATION } from '@/lib/constants';

// Searchable picker for one technical object (server-side search).
export function ObjectPicker({ value, onChange, projectId, excludeId }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ q, limit: '50' });
        if (projectId) qs.set('projectId', projectId);
        const { objects } = await apiFetch(`/api/objects?${qs}`, { signal: ctrl.signal });
        setItems(objects.filter((o) => o.id !== excludeId));
      } catch {
        /* ignore aborted */
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, projectId, excludeId]);
  return (
    <div className="rounded-md border border-line-strong bg-white shadow-sm">
      <div className="relative border-b border-line">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-navy-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search objects by name…" className="h-8 w-full pl-8 pr-3 text-[13px] focus:outline-none" />
      </div>
      <div className="max-h-56 overflow-y-auto p-1">
        {loading && items.length === 0 && <div className="px-2 py-2 text-xs text-navy-400">Searching…</div>}
        {!loading && items.length === 0 && <div className="px-2 py-2 text-xs text-navy-400">No objects found.</div>}
        {items.map((o) => (
          <button
            type="button"
            key={o.id}
            onClick={() => onChange(o)}
            className={clsx('flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-canvas', value?.id === o.id && 'bg-accent-soft')}
          >
            <span className="truncate font-mono text-[12px] text-navy-900">{o.name}</span>
            <ObjectTypeBadge type={o.type} short />
          </button>
        ))}
      </div>
    </div>
  );
}

// Create (source/target given or picked) or edit a relationship.
// The form is mounted only while open, so every opening starts from fresh state.
export function RelationshipDialog(props) {
  if (!props.open) return null;
  return <RelationshipDialogForm key={props.relationship?.id || 'new'} {...props} />;
}

function RelationshipDialogForm({ open, onClose, onSaved, isAdmin, source, target, relationship, pickSide, projectId }) {
  const { toast } = useToast();
  const s = useSubmit();
  const [type, setType] = useState(relationship?.type || 'CALLS');
  const [status, setStatus] = useState(relationship?.status || (isAdmin ? 'VERIFIED' : 'SUGGESTED'));
  const [description, setDescription] = useState(relationship?.description || '');
  const [picked, setPicked] = useState(null);

  const src = pickSide === 'source' ? picked : source;
  const tgt = pickSide === 'target' ? picked : target;

  function save() {
    s.run(async () => {
      if (relationship) {
        const body = { type, description };
        if (isAdmin) body.status = status;
        await apiFetch(`/api/relationships/${relationship.id}`, { method: 'PATCH', body });
        toast('Relationship updated');
      } else {
        if (!src || !tgt) throw new Error('Choose both objects');
        const body = { sourceId: src.id, targetId: tgt.id, type, description };
        if (isAdmin) body.status = status;
        await apiFetch('/api/relationships', { method: 'POST', body });
        toast(isAdmin ? 'Relationship created' : 'Relationship suggested for admin review');
      }
      onSaved?.();
      onClose();
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={relationship ? 'Edit relationship' : 'New relationship'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} loading={s.loading}>
            {relationship ? 'Save' : 'Create relationship'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas/60 px-3 py-2.5 text-[13px]">
          <span className="truncate font-mono font-medium text-navy-900">{src?.name || <span className="font-sans text-navy-400">Choose source…</span>}</span>
          <span className="flex shrink-0 items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-accent ring-1 ring-line">
            {type} <ArrowRight className="size-3" />
          </span>
          <span className="truncate font-mono font-medium text-navy-900">{tgt?.name || <span className="font-sans text-navy-400">Choose target…</span>}</span>
        </div>
        {pickSide && !relationship && (
          <Field label={pickSide === 'target' ? 'Target object' : 'Source object'} required>
            <ObjectPicker value={picked} onChange={setPicked} projectId={projectId} excludeId={(source || target)?.id} />
          </Field>
        )}
        <Field label="Relationship type" hint={RELATIONSHIP_TYPES[type]?.description}>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {RELATIONSHIP_TYPE_KEYS.map((k) => (
              <option key={k} value={k}>
                {k} — {RELATIONSHIP_TYPES[k].label}
              </option>
            ))}
          </Select>
        </Field>
        {isAdmin ? (
          <Field label="Verification">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(VERIFICATION).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="text-xs text-navy-500">Saved as “Suggested” until an admin verifies it.</p>
        )}
        <Field label="Notes">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. called in method onSave, reads open items" />
        </Field>
        <ErrorNote>{s.error}</ErrorNote>
      </div>
    </Modal>
  );
}
