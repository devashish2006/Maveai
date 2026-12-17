'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ReactFlow, Background, Controls, MiniMap, Handle, Position, MarkerType, useNodesState, useEdgesState } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Plus, Trash2, Save, LayoutList, X, Link2 } from 'lucide-react';
import clsx from 'clsx';
import { Button, Field, Input, Textarea, Select, ErrorNote, Badge } from '@/components/ui';
import { MultiSelect } from '@/components/ui/multi-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { STEP_TYPES, OBJECT_TYPES } from '@/lib/constants';

function StepNode({ data, selected }) {
  const t = data.stepType;
  const terminal = t === 'START' || t === 'END';
  return (
    <div
      className={clsx(
        'relative border bg-white px-3 py-2 text-left shadow-card transition-shadow',
        terminal ? 'min-w-[120px] rounded-full text-center' : 'w-[220px] rounded-lg',
        t === 'DECISION' && 'border-amber-300 bg-amber-50/60',
        t === 'START' && 'border-emerald-300 bg-emerald-50',
        t === 'END' && 'border-navy-300 bg-navy-900 text-white',
        t === 'TASK' && 'border-line-strong',
        selected && 'ring-2 ring-accent/50'
      )}
    >
      <Handle type="target" position={Position.Top} className="!size-2 !bg-navy-400" />
      {!terminal && (
        <div className="mb-0.5 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-navy-400">
          <span>
            Step {data.order}
            {t === 'DECISION' ? ' · Decision' : ''}
          </span>
          {data.objectCount > 0 && (
            <span className="flex items-center gap-0.5 text-accent">
              <Link2 className="size-3" />
              {data.objectCount}
            </span>
          )}
        </div>
      )}
      <div className={clsx('text-[13px] font-semibold', t === 'END' ? 'text-white' : 'text-navy-900')}>{data.title}</div>
      {!terminal && data.actor && <div className="mt-0.5 text-[11px] text-navy-500">{data.actor}</div>}
      <Handle type="source" position={Position.Bottom} className="!size-2 !bg-navy-400" />
    </div>
  );
}

const nodeTypes = { step: StepNode };

const toNode = (s) => ({
  id: s.id,
  type: 'step',
  position: { x: s.positionX, y: s.positionY },
  data: { title: s.title, stepType: s.stepType, order: s.order, actor: s.actor, objectCount: s.technicalObjects?.length || 0 },
});
const toEdge = (c) => ({
  id: c.id,
  source: c.sourceStepId,
  target: c.targetStepId,
  label: c.label || undefined,
  type: 'smoothstep',
  markerEnd: { type: MarkerType.ArrowClosed, color: '#67738f' },
  style: { stroke: '#67738f', strokeWidth: 1.5 },
});

export function ProcessFlowEditor({ process, canEdit, objects }) {
  const router = useRouter();
  const { toast } = useToast();
  const [nodes, setNodes, onNodesChange] = useNodesState(process.steps.map(toNode));
  const [edges, setEdges, onEdgesChange] = useEdgesState(process.connections.map(toEdge));
  const [selectedStepId, setSelectedStepId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const stepsById = useMemo(() => Object.fromEntries(process.steps.map((s) => [s.id, s])), [process.steps]);

  // Re-sync when the server data changes (after router.refresh()).
  const signature = JSON.stringify([process.steps.map((s) => [s.id, s.title, s.stepType, s.order, s.actor, s.positionX, s.positionY, s.technicalObjects?.length]), process.connections.map((c) => [c.id, c.label])]);
  useEffect(() => {
    setNodes(process.steps.map(toNode));
    setEdges(process.connections.map(toEdge));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const refresh = useCallback(() => router.refresh(), [router]);
  const fail = useCallback((e) => toast(e.message, 'error'), [toast]);

  const onConnect = useCallback(
    async (params) => {
      if (!canEdit) return;
      try {
        const { connection } = await apiFetch(`/api/processes/${process.id}/connections`, {
          method: 'POST',
          body: { sourceStepId: params.source, targetStepId: params.target },
        });
        setEdges((es) => [...es, toEdge(connection)]);
        refresh();
      } catch (e) {
        fail(e);
      }
    },
    [canEdit, process.id, setEdges, refresh, fail]
  );

  const onNodeDragStop = useCallback(
    async (_e, _node, dragged) => {
      if (!canEdit) return;
      const moved = (dragged?.length ? dragged : [_node]).map((n) => ({ id: n.id, x: n.position.x, y: n.position.y }));
      try {
        await apiFetch(`/api/processes/${process.id}/layout`, { method: 'PUT', body: { positions: moved } });
      } catch (e) {
        fail(e);
      }
    },
    [canEdit, process.id, fail]
  );

  const onNodesDelete = useCallback(
    async (deleted) => {
      try {
        for (const n of deleted) await apiFetch(`/api/steps/${n.id}`, { method: 'DELETE' });
        toast(deleted.length > 1 ? `${deleted.length} steps deleted` : 'Step deleted');
        setSelectedStepId(null);
        refresh();
      } catch (e) {
        fail(e);
        refresh();
      }
    },
    [toast, refresh, fail]
  );

  const onEdgesDelete = useCallback(
    async (deleted) => {
      try {
        for (const ed of deleted) await apiFetch(`/api/connections/${ed.id}`, { method: 'DELETE' });
        setSelectedEdgeId(null);
        refresh();
      } catch (e) {
        fail(e);
        refresh();
      }
    },
    [refresh, fail]
  );

  async function addStep() {
    const maxY = nodes.reduce((m, n) => Math.max(m, n.position.y), -130);
    try {
      const { step } = await apiFetch(`/api/processes/${process.id}/steps`, {
        method: 'POST',
        body: { title: 'New step', stepType: 'TASK', positionX: 250, positionY: maxY + 130 },
      });
      setNodes((ns) => [...ns, toNode(step)]);
      setSelectedStepId(step.id);
      refresh();
    } catch (e) {
      fail(e);
    }
  }

  async function arrange() {
    const ordered = [...process.steps].sort((a, b) => a.order - b.order);
    const positions = ordered.map((s, i) => ({ id: s.id, x: 250, y: i * 130 }));
    try {
      await apiFetch(`/api/processes/${process.id}/layout`, { method: 'PUT', body: { positions } });
      setNodes((ns) => ns.map((n) => {
        const p = positions.find((x) => x.id === n.id);
        return p ? { ...n, position: { x: p.x, y: p.y } } : n;
      }));
      refresh();
    } catch (e) {
      fail(e);
    }
  }

  const selectedStep = selectedStepId ? stepsById[selectedStepId] : null;
  const selectedEdge = selectedEdgeId ? process.connections.find((c) => c.id === selectedEdgeId) : null;

  return (
    <div className="relative flex h-[560px] overflow-hidden rounded-xl border border-line bg-white shadow-card">
      <div className="relative flex-1">
        <ReactFlow
          colorMode="light"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStop={onNodeDragStop}
          onNodesDelete={canEdit ? onNodesDelete : undefined}
          onEdgesDelete={canEdit ? onEdgesDelete : undefined}
          onNodeClick={(_e, n) => {
            setSelectedEdgeId(null);
            setSelectedStepId(n.id);
          }}
          onEdgeClick={(_e, ed) => {
            setSelectedStepId(null);
            setSelectedEdgeId(ed.id);
          }}
          onPaneClick={() => {
            setSelectedStepId(null);
            setSelectedEdgeId(null);
          }}
          nodesDraggable={canEdit}
          nodesConnectable={canEdit}
          deleteKeyCode={canEdit ? ['Delete', 'Backspace'] : null}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
          minZoom={0.2}
        >
          <Background gap={18} color="#e6e9f0" />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable className="!hidden md:!block" nodeColor="#c7d2fe" />
        </ReactFlow>
        <div className="absolute left-3 top-3 z-10 flex gap-2">
          {canEdit ? (
            <>
              <Button size="sm" variant="primary" icon={Plus} onClick={addStep}>
                Add step
              </Button>
              <Button size="sm" icon={LayoutList} onClick={arrange}>
                Arrange by order
              </Button>
            </>
          ) : (
            <Badge tone="gray">Read-only</Badge>
          )}
        </div>
        {canEdit && (
          <div className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-md bg-white/90 px-2 py-1 text-[11px] text-navy-500 shadow-card">
            Drag from a step&apos;s bottom handle to another step to connect · select + Delete to remove
          </div>
        )}
      </div>
      {selectedStep && (
        <StepPanel
          key={selectedStep.id}
          step={selectedStep}
          canEdit={canEdit}
          objects={objects}
          onClose={() => setSelectedStepId(null)}
          onSaved={refresh}
          onDeleted={() => {
            setNodes((ns) => ns.filter((n) => n.id !== selectedStep.id));
            setSelectedStepId(null);
            refresh();
          }}
        />
      )}
      {selectedEdge && canEdit && (
        <EdgePanel
          key={selectedEdge.id}
          edge={selectedEdge}
          onClose={() => setSelectedEdgeId(null)}
          onChanged={(deleted) => {
            if (deleted) setEdges((es) => es.filter((e) => e.id !== selectedEdge.id));
            setSelectedEdgeId(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function StepPanel({ step, canEdit, objects, onClose, onSaved, onDeleted }) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    title: step.title,
    description: step.description || '',
    actor: step.actor || '',
    inputs: step.inputs || '',
    outputs: step.outputs || '',
    stepType: step.stepType,
    order: step.order,
    objectIds: (step.technicalObjects || []).map((o) => o.id),
  });
  const s = useSubmit();
  const options = useMemo(() => objects.map((o) => ({ value: o.id, label: o.name, hint: OBJECT_TYPES[o.type]?.short })), [objects]);

  const save = (e) => {
    e.preventDefault();
    s.run(async () => {
      await apiFetch(`/api/steps/${step.id}`, { method: 'PATCH', body: { ...form, order: Number(form.order) || 0 } });
      toast('Step saved');
      onSaved();
    });
  };
  const remove = () =>
    s.run(async () => {
      if (!confirm(`Delete step "${step.title}"?`)) return;
      await apiFetch(`/api/steps/${step.id}`, { method: 'DELETE' });
      toast('Step deleted');
      onDeleted();
    });

  return (
    <aside className="w-[340px] shrink-0 overflow-y-auto border-l border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="text-sm font-semibold text-navy-900">{canEdit ? 'Edit step' : 'Step details'}</div>
        <button onClick={onClose} className="rounded p-1 text-navy-500 hover:bg-canvas" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      {canEdit ? (
        <form onSubmit={save} className="space-y-3 p-4">
          <Field label="Title" required>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <Select value={form.stepType} onChange={(e) => setForm({ ...form, stepType: e.target.value })}>
                {Object.entries(STEP_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Order">
              <Input type="number" min={0} value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
            </Field>
          </div>
          <Field label="Actor / role">
            <Input value={form.actor} onChange={(e) => setForm({ ...form, actor: e.target.value })} />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Inputs">
            <Textarea rows={2} value={form.inputs} onChange={(e) => setForm({ ...form, inputs: e.target.value })} />
          </Field>
          <Field label="Outputs">
            <Textarea rows={2} value={form.outputs} onChange={(e) => setForm({ ...form, outputs: e.target.value })} />
          </Field>
          <Field label="Technical objects used in this step">
            <MultiSelect options={options} value={form.objectIds} onChange={(v) => setForm({ ...form, objectIds: v })} emptyText="No technical objects in this project yet" />
          </Field>
          <ErrorNote>{s.error}</ErrorNote>
          <div className="flex justify-between gap-2 pt-1">
            <Button type="button" variant="danger-ghost" size="sm" icon={Trash2} onClick={remove}>
              Delete
            </Button>
            <Button type="submit" variant="primary" size="sm" icon={Save} loading={s.loading}>
              Save step
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3 p-4 text-[13px]">
          <div className="font-semibold text-navy-900">{step.title}</div>
          <Badge tone="gray">{STEP_TYPES[step.stepType]}</Badge>
          {[['Actor', step.actor], ['Description', step.description], ['Inputs', step.inputs], ['Outputs', step.outputs]].map(([k, v]) => (
            <div key={k}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">{k}</div>
              <p className="whitespace-pre-wrap text-navy-800">{v || '—'}</p>
            </div>
          ))}
          {step.technicalObjects?.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Technical objects</div>
              <ul className="mt-1 space-y-1">
                {step.technicalObjects.map((o) => (
                  <li key={o.id}>
                    <a href={`/technical/${o.id}`} className="text-accent hover:underline">
                      {o.name}
                    </a>{' '}
                    <span className="text-xs text-navy-400">{OBJECT_TYPES[o.type]?.short}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function EdgePanel({ edge, onClose, onChanged }) {
  const { toast } = useToast();
  const [label, setLabel] = useState(edge.label || '');
  const s = useSubmit();
  return (
    <aside className="w-[300px] shrink-0 border-l border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="text-sm font-semibold text-navy-900">Connection</div>
        <button onClick={onClose} className="rounded p-1 text-navy-500 hover:bg-canvas" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      <div className="space-y-3 p-4">
        <Field label="Label" hint="e.g. Yes / No for a decision">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} />
        </Field>
        <ErrorNote>{s.error}</ErrorNote>
        <div className="flex justify-between">
          <Button
            size="sm"
            variant="danger-ghost"
            icon={Trash2}
            onClick={() =>
              s.run(async () => {
                await apiFetch(`/api/connections/${edge.id}`, { method: 'DELETE' });
                toast('Connection removed');
                onChanged(true);
              })
            }
          >
            Remove
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={s.loading}
            onClick={() =>
              s.run(async () => {
                await apiFetch(`/api/connections/${edge.id}`, { method: 'PATCH', body: { label: label || null } });
                toast('Connection updated');
                onChanged(false);
              })
            }
          >
            Save
          </Button>
        </div>
      </div>
    </aside>
  );
}
