'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, ShieldCheck, Plus, ArrowRight, ArrowLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { Button, Select, Badge, Card, CardHeader, EmptyState } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { ObjectTypeBadge, VerificationBadge, OriginBadge } from '@/components/badges';
import { RelationshipDialog } from '@/components/technical/relationship-dialog';
import { apiFetch } from '@/lib/client-api';
import { VERIFICATION, href } from '@/lib/constants';

export function VerifyControl({ objectId, status }) {
  const router = useRouter();
  const { toast } = useToast();
  const [value, setValue] = useState(status);
  const [loading, setLoading] = useState(false);
  return (
    <div className="flex items-center gap-1.5">
      <ShieldCheck className="size-4 text-navy-400" />
      <Select
        value={value}
        disabled={loading}
        className="h-9 w-56"
        onChange={async (e) => {
          const next = e.target.value;
          setValue(next);
          setLoading(true);
          try {
            await apiFetch(`/api/objects/${objectId}/verify`, { method: 'POST', body: { status: next } });
            toast(`Marked as ${VERIFICATION[next].label.toLowerCase()}`);
            router.refresh();
          } catch (err) {
            toast(err.message, 'error');
            setValue(status);
          } finally {
            setLoading(false);
          }
        }}
      >
        {Object.entries(VERIFICATION).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function EditObjectButton({ id }) {
  return (
    <Button href={`/technical/${id}/edit`} icon={Pencil}>
      Edit
    </Button>
  );
}

// Incoming / outgoing relationship lists with create, edit and delete.
function RelationshipSection({ title, rows, dir, object, canEdit, isAdmin, canDelete, setDialog, remove }) {
  return (
  <div>
    <div className="flex items-center justify-between border-b border-line bg-canvas/50 px-5 py-2">
      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-navy-500">
        {dir === 'out' ? <ArrowRight className="size-3.5" /> : <ArrowLeft className="size-3.5" />} {title} ({rows.length})
      </span>
      {canEdit && (
        <Button
          size="xs"
          variant="ghost"
          icon={Plus}
          onClick={() => setDialog(dir === 'out' ? { source: object, pickSide: 'target' } : { target: object, pickSide: 'source' })}
        >
          Add
        </Button>
      )}
    </div>
    {rows.length === 0 ? (
      <p className="px-5 py-3 text-[13px] text-navy-400">None</p>
    ) : (
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const other = dir === 'out' ? r.target : r.source;
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5 text-[13px]">
              <Badge tone="blue">{r.type}</Badge>
              <Link href={href.object(other.id)} className="font-mono font-medium text-navy-900 hover:text-accent">
                {other.name}
              </Link>
              <ObjectTypeBadge type={other.type} short />
              <span className="ml-auto flex items-center gap-1.5">
                <VerificationBadge status={r.status} />
                <OriginBadge origin={r.origin} />
                {canEdit && (isAdmin || r.status !== 'VERIFIED') && (
                  <Button size="xs" variant="ghost" icon={Pencil} onClick={() => setDialog({ relationship: r, source: dir === 'out' ? object : other, target: dir === 'out' ? other : object })} aria-label="Edit relationship" />
                )}
                {canEdit && canDelete(r) && <Button size="xs" variant="danger-ghost" icon={Trash2} onClick={() => remove(r)} aria-label="Delete relationship" />}
              </span>
              {r.description && <div className="w-full pl-1 text-xs text-navy-500">{r.description}</div>}
            </li>
          );
        })}
      </ul>
    )}
  </div>
  );
}

export function RelationshipManager({ object, outgoing, incoming, canEdit, isAdmin, userId }) {
  const router = useRouter();
  const { toast } = useToast();
  const [dialog, setDialog] = useState(null);

  async function remove(rel) {
    if (!confirm('Delete this relationship?')) return;
    try {
      await apiFetch(`/api/relationships/${rel.id}`, { method: 'DELETE' });
      toast('Relationship deleted');
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  const canDelete = (rel) => isAdmin || (rel.createdById === userId && rel.status !== 'VERIFIED');

  const sectionProps = { object, canEdit, isAdmin, canDelete, setDialog, remove };

  return (
    <Card>
      <CardHeader title="Relationships" description="Manually verified relationships are distinguished from imported, suggested and unverified ones." />
      {outgoing.length === 0 && incoming.length === 0 && !canEdit ? (
        <EmptyState title="No relationships yet" />
      ) : (
        <>
          <RelationshipSection title="Outgoing" rows={outgoing} dir="out" {...sectionProps} />
          <RelationshipSection title="Incoming" rows={incoming} dir="in" {...sectionProps} />
        </>
      )}
      <RelationshipDialog
        open={!!dialog}
        onClose={() => setDialog(null)}
        onSaved={() => router.refresh()}
        isAdmin={isAdmin}
        source={dialog?.source}
        target={dialog?.target}
        relationship={dialog?.relationship}
        pickSide={dialog?.pickSide}
        projectId={object.projectId}
      />
    </Card>
  );
}
