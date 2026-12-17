'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, MiniMap, Handle, Position, MarkerType,
  useNodesState, useReactFlow, getBezierPath, EdgeLabelRenderer,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  X, ExternalLink, FileText, Pencil, Trash2, Network, Sparkles, Search, Check, Tag, AppWindow, LayoutTemplate, FileCode2, Boxes, Cable, Plug, Globe,
  Braces, ScrollText, Box, Zap, Table2, Layers, ShieldCheck, Wand2, ListChecks,
} from 'lucide-react';
import clsx from 'clsx';
import { Button, Badge, EmptyState } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { ObjectTypeBadge, VerificationBadge, OriginBadge } from '@/components/badges';
import { RelationshipDialog } from '@/components/technical/relationship-dialog';
import { useJob, JobProgress } from '@/components/common/job-progress';
import { apiFetch } from '@/lib/client-api';
import { OBJECT_TYPES, RELATIONSHIP_TYPES, RELATIONSHIP_TYPE_KEYS, href } from '@/lib/constants';

export const REL_COLORS = { CALLS: '#2563eb', INVOKES: '#7c3aed', READS: '#059669', UPDATES: '#e11d48', USES: '#0891b2', BELONGS_TO: '#94a3b8', DESCRIBES: '#60a5fa' };
const TYPE_ICON = {
  UI5_APPLICATION: AppWindow, UI5_VIEW: LayoutTemplate, UI5_CONTROLLER: FileCode2, UI5_MODEL: Boxes, DATA_PROVIDER: Cable, API: Plug, ODATA_SERVICE: Globe,
  FUNCTION_MODULE: Braces, ABAP_PROGRAM: ScrollText, ABAP_CLASS: Box, BAPI: Zap, SAP_TABLE: Table2, SAP_STRUCTURE: Layers,
};
const LANES = [
  { key: 'frontend', label: 'Frontend', sub: 'SAPUI5 apps · views · controllers', layers: [0, 1, 2, 3], bg: 'rgba(14,165,233,0.055)', border: 'rgba(14,165,233,0.28)', color: '#0369a1' },
  { key: 'api', label: 'Services', sub: 'OData services · APIs', layers: [4], bg: 'rgba(139,92,246,0.06)', border: 'rgba(139,92,246,0.28)', color: '#6d28d9' },
  { key: 'backend', label: 'Backend', sub: 'ABAP classes · FMs · BAPIs', layers: [5, 6], bg: 'rgba(37,99,235,0.055)', border: 'rgba(37,99,235,0.26)', color: '#1d4ed8' },
  { key: 'data', label: 'Data', sub: 'Tables · structures', layers: [7], bg: 'rgba(225,29,72,0.045)', border: 'rgba(225,29,72,0.24)', color: '#be123c' },
];
const NODE_W = 232;
const NODE_H = 76;
const COL_GAP = 292;
const LANE_GAP = 70;
const ROW_GAP = 98;
const MAX_ROWS = 9; // taller columns wrap into side-by-side sub-columns
const SUB_GAP = NODE_W + 36;

const isAI = (r) => r.origin === 'AUTO_SUGGESTED';
const isCodeEvidence = (r) => r.description?.startsWith('Code analysis');
const strokeFor = (r) => (r.status === 'VERIFIED' ? { dash: undefined, width: 2.1 } : r.status === 'DEMO' ? { dash: '2 5', width: 1.7 } : { dash: '7 5', width: 1.7 });

// ── Nodes & edges ────────────────────────────────────────────────────────────
function StatusDot({ status }) {
  const cls = status === 'VERIFIED' ? 'bg-emerald-500' : status === 'SUGGESTED' ? 'bg-amber-500' : status === 'DEMO' ? 'bg-violet-500' : 'bg-slate-300';
  return <span className={clsx('size-2 shrink-0 rounded-full ring-2 ring-white', cls)} title={status} />;
}

function ObjNode({ data, selected }) {
  const t = OBJECT_TYPES[data.type] || { color: '#64748b', short: data.type };
  const Icon = TYPE_ICON[data.type] || Box;
  const strong = selected || data.state === 'focus';
  return (
    <div
      className={clsx(
        'relative rounded-xl border bg-white transition-all duration-200',
        data.state === 'dim' ? 'opacity-20 saturate-50' : 'opacity-100',
        strong ? 'shadow-xl' : 'shadow-[0_1px_3px_rgba(16,24,40,0.08)] hover:-translate-y-0.5 hover:shadow-lg'
      )}
      style={{ width: NODE_W, borderColor: strong || data.state === 'near' ? t.color : '#e2e8f0', boxShadow: strong ? `0 0 0 3px ${t.color}33, 0 12px 28px -8px ${t.color}55` : undefined }}
    >
      <Handle type="target" position={Position.Left} className="!size-2.5 !border-2 !border-white" style={{ background: t.color }} />
      <div className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full" style={{ background: t.color }} />
      <div className="flex items-center gap-2.5 py-2.5 pl-3.5 pr-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `${t.color}16`, color: t.color }}>
          <Icon className="size-[18px]" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[9.5px] font-bold uppercase tracking-[0.08em]" style={{ color: t.color }}>
              {t.short}
            </span>
            <StatusDot status={data.status} />
          </div>
          <div className="truncate font-mono text-[12.5px] font-semibold leading-snug text-navy-900" title={data.name}>
            {data.name}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-navy-400">
            <span>
              {data.inCount} in · {data.outCount} out
            </span>
            {data.aiCount > 0 && (
              <span className="inline-flex items-center gap-0.5 font-medium text-amber-600" title="AI-suggested relationships awaiting review">
                <Sparkles className="size-2.5" />
                {data.aiCount}
              </span>
            )}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!size-2.5 !border-2 !border-white" style={{ background: t.color }} />
    </div>
  );
}

function LaneNode({ data }) {
  return (
    <div className="h-full w-full rounded-[28px] border-2 border-dashed" style={{ background: data.bg, borderColor: data.border }}>
      <div className="px-6 pt-4">
        <div className="text-[13px] font-extrabold uppercase tracking-[0.16em]" style={{ color: data.color }}>
          {data.label}
        </div>
        <div className="text-[11px] text-navy-400">
          {data.sub} · {data.count}
        </div>
      </div>
    </div>
  );
}

function DocNode({ data }) {
  return (
    <div className={clsx('flex w-[210px] items-center gap-2 rounded-lg border border-blue-200 bg-white/95 px-2.5 py-2 text-[11px] text-blue-900 shadow-sm', data.state === 'dim' && 'opacity-25')}>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600">
        <FileText className="size-3.5" />
      </span>
      <span className="line-clamp-2 leading-tight" title={data.title}>
        {data.title}
      </span>
      <Handle type="source" position={Position.Bottom} className="!size-1.5 !bg-blue-300" />
    </div>
  );
}

function RelEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }) {
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, curvature: 0.32 });
  const r = data.rel;
  const color = data.doc ? '#93c5fd' : REL_COLORS[r.type] || '#94a3b8';
  const s = data.doc ? { dash: '2 4', width: 1.3 } : strokeFor(r);
  const hl = data.state === 'hl';
  const dim = data.state === 'dim';
  return (
    <>
      {hl && <path d={path} fill="none" stroke={color} strokeOpacity={0.16} strokeWidth={10} strokeLinecap="round" />}
      <path
        d={path}
        fill="none"
        className={clsx('rel-path', hl && 'rel-flow')}
        stroke={color}
        strokeWidth={hl ? s.width + 1 : s.width}
        strokeDasharray={hl ? undefined : s.dash}
        strokeOpacity={dim ? 0.1 : 0.85}
        markerEnd={markerEnd}
        style={{ transition: 'stroke-opacity 0.2s' }}
      />
      <path d={path} fill="none" stroke="transparent" strokeWidth={16} className="react-flow__edge-interaction" />
      {!data.doc && (hl || data.showLabels) && !dim && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute flex items-center gap-1 rounded-full border bg-white px-1.5 py-[1px] text-[9.5px] font-bold tracking-wide shadow-sm"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, color, borderColor: `${color}55` }}
          >
            {isAI(r) && r.status !== 'VERIFIED' && <Sparkles className="size-2.5 text-amber-500" />}
            {r.status === 'VERIFIED' && <ShieldCheck className="size-2.5 text-emerald-600" />}
            {r.type}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = { obj: ObjNode, lane: LaneNode, doc: DocNode };
const edgeTypes = { rel: RelEdge };

// ── Layout: lanes → columns (object layers) → rows ordered by barycenter ────
function layout(objects, relationships, documents) {
  const cols = {};
  for (const o of objects) (cols[OBJECT_TYPES[o.type]?.layer ?? 5] ||= []).push(o);
  const layers = Object.keys(cols).map(Number).sort((a, b) => a - b);
  const nb = {};
  for (const r of relationships) {
    (nb[r.sourceId] ||= []).push(r.targetId);
    (nb[r.targetId] ||= []).push(r.sourceId);
  }
  const order = {};
  layers.forEach((l) => {
    cols[l].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
    cols[l].forEach((o, i) => (order[o.id] = i - (cols[l].length - 1) / 2));
  });
  for (let pass = 0; pass < 4; pass++) {
    const seq = pass % 2 === 0 ? layers : [...layers].reverse();
    for (const l of seq) {
      const scored = cols[l].map((o) => {
        const ns = (nb[o.id] || []).filter((id) => order[id] !== undefined && id !== o.id);
        return { o, s: ns.length ? ns.reduce((sum, id) => sum + order[id], 0) / ns.length : order[o.id] };
      });
      scored.sort((a, b) => a.s - b.s);
      cols[l] = scored.map((x) => x.o);
      cols[l].forEach((o, i) => (order[o.id] = i - (cols[l].length - 1) / 2));
    }
  }

  const laneOf = (layer) => LANES.find((ln) => ln.layers.includes(layer)) || LANES[2];
  const colX = {};
  const subCols = {};
  let x = 0;
  let prevLane = null;
  for (const l of layers) {
    const lane = laneOf(l);
    if (prevLane && prevLane !== lane) x += LANE_GAP;
    colX[l] = x;
    subCols[l] = Math.ceil(cols[l].length / MAX_ROWS);
    x += COL_GAP + (subCols[l] - 1) * SUB_GAP;
    prevLane = lane;
  }

  const counts = {};
  for (const r of relationships) {
    (counts[r.sourceId] ||= { in: 0, out: 0, ai: 0 }).out++;
    (counts[r.targetId] ||= { in: 0, out: 0, ai: 0 }).in++;
    if (isAI(r) && r.status !== 'VERIFIED') {
      counts[r.sourceId].ai++;
      counts[r.targetId].ai++;
    }
  }

  const nodes = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const l of layers) {
    const k = subCols[l];
    const rows = Math.ceil(cols[l].length / k);
    for (const [i, o] of cols[l].entries()) {
      // Interleave across sub-columns so the barycentric top-to-bottom order is kept.
      const sub = i % k;
      const y = (Math.floor(i / k) - (rows - 1) / 2) * ROW_GAP + (k > 1 ? (sub - (k - 1) / 2) * (ROW_GAP / k) * 0.5 : 0);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      const c = counts[o.id] || { in: 0, out: 0, ai: 0 };
      nodes.push({ id: o.id, type: 'obj', position: { x: colX[l] + sub * SUB_GAP, y }, data: { ...o, inCount: c.in, outCount: c.out, aiCount: c.ai }, zIndex: 2 });
    }
  }
  const top = minY - 92;
  const bottom = maxY + NODE_H + 36;
  for (const lane of LANES) {
    const ls = layers.filter((l) => lane.layers.includes(l));
    if (!ls.length) continue;
    const x0 = Math.min(...ls.map((l) => colX[l])) - 32;
    const x1 = Math.max(...ls.map((l) => colX[l] + (subCols[l] - 1) * SUB_GAP)) + NODE_W + 32;
    const count = ls.reduce((n, l) => n + cols[l].length, 0);
    nodes.push({
      id: `lane-${lane.key}`,
      type: 'lane',
      position: { x: x0, y: top },
      data: { ...lane, count: `${count} object${count === 1 ? '' : 's'}` },
      style: { width: x1 - x0, height: bottom - top },
      selectable: false,
      draggable: false,
      focusable: false,
      zIndex: -1,
    });
  }
  if (documents.length) {
    const span = Math.max(x - COL_GAP + NODE_W, documents.length * 230);
    documents.forEach((d, i) =>
      nodes.push({ id: `doc-${d.id}`, type: 'doc', position: { x: documents.length === 1 ? span / 2 - 105 : (i * (span - 210)) / (documents.length - 1), y: top - 120 }, data: d, zIndex: 2 })
    );
  }
  return nodes;
}

// ── Main component ──────────────────────────────────────────────────────────
export function RelationshipGraph(props) {
  return (
    <ReactFlowProvider>
      <GraphInner {...props} />
    </ReactFlowProvider>
  );
}

function GraphInner({ data, focusId, canEdit, isAdmin, height = 640, projectId, applicationId, emptyHint }) {
  const router = useRouter();
  const { toast } = useToast();
  const rf = useReactFlow();
  const [typeFilter, setTypeFilter] = useState(() => Object.fromEntries(RELATIONSHIP_TYPE_KEYS.map((k) => [k, true])));
  const [show, setShow] = useState('all');
  const [showLabels, setShowLabels] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [selected, setSelected] = useState(null);
  const [hoverId, setHoverId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [query, setQuery] = useState('');

  const graphProjectId = projectId || data.objects[0]?.projectId;
  const { job, setJob, running } = useJob(isAdmin && graphProjectId ? `graph:${graphProjectId}` : null, {
    onDone: (j) => {
      toast(j.status === 'done' ? j.message : `AI graph build failed: ${j.message}`, j.status === 'done' ? 'success' : 'error');
      router.refresh();
    },
  });

  const objById = useMemo(() => Object.fromEntries(data.objects.map((o) => [o.id, o])), [data.objects]);
  const pendingAI = useMemo(() => data.relationships.filter((r) => isAI(r) && r.status !== 'VERIFIED'), [data.relationships]);
  const verifiedCount = useMemo(() => data.relationships.filter((r) => r.status === 'VERIFIED').length, [data.relationships]);
  const visibleRels = useMemo(
    () => data.relationships.filter((r) => typeFilter[r.type] && (show === 'all' || (show === 'verified' ? r.status === 'VERIFIED' : isAI(r) && r.status !== 'VERIFIED'))),
    [data.relationships, typeFilter, show]
  );

  const baseNodes = useMemo(() => layout(data.objects, data.relationships, showDocs ? data.documents : []), [data, showDocs]);
  const [nodes, setNodes, onNodesChange] = useNodesState(baseNodes);
  useEffect(() => setNodes(baseNodes), [baseNodes, setNodes]);
  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ padding: 0.06, duration: 450, maxZoom: 1.05 }), 60);
    return () => clearTimeout(t);
  }, [baseNodes, rf]);

  const activeNode = selected?.kind === 'node' ? selected.id : hoverId;
  const activeEdge = selected?.kind === 'edge' ? selected.id : null;
  const near = useMemo(() => {
    if (!activeNode && !activeEdge) return null;
    const ns = new Set();
    const es = new Set();
    for (const r of visibleRels) {
      if ((activeNode && (r.sourceId === activeNode || r.targetId === activeNode)) || r.id === activeEdge) {
        ns.add(r.sourceId);
        ns.add(r.targetId);
        es.add(r.id);
      }
    }
    if (activeNode) ns.add(activeNode);
    return { ns, es };
  }, [activeNode, activeEdge, visibleRels]);

  const viewNodes = useMemo(
    () =>
      nodes.map((n) => {
        if (n.type === 'lane') return n;
        const state = near ? (n.id === activeNode ? 'focus' : near.ns.has(n.id) ? 'near' : 'dim') : n.id === focusId ? 'focus' : undefined;
        return n.data.state === state ? n : { ...n, data: { ...n.data, state } };
      }),
    [nodes, near, activeNode, focusId]
  );

  const edges = useMemo(() => {
    const out = visibleRels.map((r) => ({
      id: r.id,
      source: r.sourceId,
      target: r.targetId,
      type: 'rel',
      zIndex: 1,
      data: { rel: r, showLabels, state: near ? (near.es.has(r.id) ? 'hl' : 'dim') : undefined },
      markerEnd: { type: MarkerType.ArrowClosed, color: REL_COLORS[r.type], width: 15, height: 15 },
    }));
    if (showDocs && typeFilter.DESCRIBES) {
      for (const d of data.documents)
        for (const o of d.technicalObjects)
          out.push({ id: `doc-${d.id}-${o.id}`, source: `doc-${d.id}`, target: o.id, type: 'rel', selectable: false, data: { doc: true, state: near ? (near.ns.has(o.id) ? undefined : 'dim') : undefined }, markerEnd: { type: MarkerType.ArrowClosed, color: '#93c5fd' } });
    }
    return out;
  }, [visibleRels, showLabels, near, showDocs, typeFilter.DESCRIBES, data.documents]);

  const focusObject = useCallback(
    (id) => {
      setSelected({ kind: 'node', id });
      rf.fitView({ nodes: [{ id }], duration: 600, maxZoom: 1.25, padding: 0.8 });
    },
    [rf]
  );

  function onSearch(e) {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const hit = data.objects.find((o) => o.name.toLowerCase() === q) || data.objects.find((o) => o.name.toLowerCase().includes(q));
    if (hit) focusObject(hit.id);
    else toast(`No object matching “${query}”`, 'error');
  }

  const onConnect = useCallback(
    (params) => {
      if (!canEdit || params.source?.startsWith('doc-')) return;
      setDialog({ source: objById[params.source], target: objById[params.target] });
    },
    [canEdit, objById]
  );

  async function buildWithAI() {
    if (!confirm('Let the AI read all indexed documents and code of this project and propose the relationship graph?\n\nEverything it finds is stored as "AI-suggested" until an admin accepts it. Verified relationships are never changed.')) return;
    try {
      const { job: j } = await apiFetch('/api/ai/graph', { method: 'POST', body: { projectId: graphProjectId, applicationId: applicationId || null } });
      setJob(j);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function review(ids, action) {
    if (!ids.length) return;
    try {
      const r = await apiFetch('/api/relationships/review', { method: 'POST', body: { ids, action } });
      toast(action === 'accept' ? `${r.accepted} relationship${r.accepted === 1 ? '' : 's'} verified` : `${r.rejected} suggestion${r.rejected === 1 ? '' : 's'} rejected`);
      setSelected(null);
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function removeRel(rel) {
    if (!confirm('Delete this relationship?')) return;
    try {
      await apiFetch(`/api/relationships/${rel.id}`, { method: 'DELETE' });
      toast('Relationship deleted');
      setSelected(null);
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  if (data.objects.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-white shadow-card">
        <EmptyState
          icon={Network}
          title="No technical objects to visualise yet"
          description={emptyHint || 'Create or import technical objects (or load the demo dataset in Settings) to see the data flow here.'}
        />
      </div>
    );
  }

  const selNode = selected?.kind === 'node' ? objById[selected.id] : null;
  const selEdge = selected?.kind === 'edge' ? data.relationships.find((r) => r.id === selected.id) : null;
  const showReview = reviewOpen && !selNode && !selEdge;

  return (
    <div className="rel-graph space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-2 shadow-card">
        <form onSubmit={onSearch} className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-navy-400" />
          <input
            list="graph-objects"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find object…"
            className="h-8 w-48 rounded-md border border-line-strong bg-white pl-8 pr-2 text-xs focus:border-accent focus:outline-none"
          />
          <datalist id="graph-objects">
            {data.objects.map((o) => (
              <option key={o.id} value={o.name} />
            ))}
          </datalist>
        </form>
        <span className="h-5 w-px bg-line" />
        <div className="flex flex-wrap items-center gap-1">
          {RELATIONSHIP_TYPE_KEYS.map((k) => (
            <button
              key={k}
              onClick={() => setTypeFilter({ ...typeFilter, [k]: !typeFilter[k] })}
              title={RELATIONSHIP_TYPES[k].description}
              className={clsx('flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition', typeFilter[k] ? 'bg-white text-navy-800' : 'border-transparent bg-slate-100 text-navy-300 line-through')}
              style={typeFilter[k] ? { borderColor: `${REL_COLORS[k]}66` } : undefined}
            >
              <span className="size-2 rounded-full" style={{ background: REL_COLORS[k] }} />
              {k}
            </button>
          ))}
        </div>
        <span className="h-5 w-px bg-line" />
        <div className="flex rounded-md border border-line-strong p-0.5 text-[11px] font-medium">
          {[
            ['all', 'All'],
            ['verified', 'Verified'],
            ['ai', 'AI-suggested'],
          ].map(([k, l]) => (
            <button key={k} onClick={() => setShow(k)} className={clsx('rounded px-2 py-1', show === k ? 'bg-navy-900 text-white' : 'text-navy-600 hover:bg-canvas')}>
              {l}
            </button>
          ))}
        </div>
        <button onClick={() => setShowLabels((v) => !v)} className={clsx('flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium', showLabels ? 'bg-accent-soft text-accent' : 'text-navy-500 hover:bg-canvas')}>
          <Tag className="size-3.5" /> Labels
        </button>
        <button onClick={() => setShowDocs((v) => !v)} className={clsx('flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium', showDocs ? 'bg-accent-soft text-accent' : 'text-navy-500 hover:bg-canvas')}>
          <FileText className="size-3.5" /> Documents
        </button>
        {isAdmin && (
          <div className="ml-auto flex items-center gap-2">
            {pendingAI.length > 0 && (
              <Button size="sm" icon={ListChecks} onClick={() => { setSelected(null); setReviewOpen((v) => !v); }}>
                Review AI ({pendingAI.length})
              </Button>
            )}
            <Button size="sm" variant="primary" icon={Sparkles} loading={running} onClick={buildWithAI}>
              {running ? 'AI is building…' : 'Build graph with AI'}
            </Button>
          </div>
        )}
      </div>

      {running && <JobProgress job={job} compact />}

      {/* Canvas */}
      <div className="relative flex overflow-hidden rounded-2xl border border-line shadow-card" style={{ height }}>
        <div className="relative flex-1 bg-gradient-to-br from-slate-50 via-white to-indigo-50/50">
          <ReactFlow
            nodes={viewNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onConnect={onConnect}
            nodesConnectable={canEdit}
            onNodeClick={(_e, n) => n.type === 'obj' && setSelected({ kind: 'node', id: n.id })}
            onNodeDoubleClick={(_e, n) => (n.type === 'obj' ? router.push(href.object(n.id)) : n.type === 'doc' && router.push(href.document(n.data.id)))}
            onNodeMouseEnter={(_e, n) => n.type === 'obj' && setHoverId(n.id)}
            onNodeMouseLeave={() => setHoverId(null)}
            onEdgeClick={(_e, ed) => ed.data?.rel && setSelected({ kind: 'edge', id: ed.id })}
            onPaneClick={() => setSelected(null)}
            deleteKeyCode={null}
            minZoom={0.08}
            maxZoom={2}
            proOptions={{ hideAttribution: true }}
            colorMode="light"
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="#cbd5e1" />
            <Controls showInteractive={false} position="bottom-right" />
            <MiniMap
              pannable
              zoomable
              position="top-right"
              className="!hidden !rounded-lg !border !border-line !shadow-card md:!block"
              nodeColor={(n) => (n.type === 'lane' ? 'transparent' : n.type === 'doc' ? '#bfdbfe' : OBJECT_TYPES[n.data.type]?.color || '#c7d2fe')}
              nodeStrokeWidth={0}
              nodeBorderRadius={8}
              maskColor="rgba(241,245,249,0.65)"
            />
          </ReactFlow>

          {/* Stats */}
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">
            <Stat icon={Network} label="objects" value={data.objects.length} />
            <Stat icon={Wand2} label="relationships" value={data.relationships.length} />
            <Stat icon={ShieldCheck} label="verified" value={verifiedCount} tone="text-emerald-700" />
            {pendingAI.length > 0 && <Stat icon={Sparkles} label="AI-suggested" value={pendingAI.length} tone="text-amber-700" />}
          </div>

          {/* Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden max-w-[560px] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-white/90 px-3 py-2 text-[10.5px] text-navy-500 shadow-card backdrop-blur md:flex">
            <LineSample color="#334155">Verified</LineSample>
            <LineSample color="#334155" dash="7 5">
              Suggested / unverified
            </LineSample>
            <LineSample color="#334155" dash="2 5">
              Demo
            </LineSample>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="size-3 text-amber-500" /> AI-suggested
            </span>
            <span className="text-navy-400">· hover a node to trace its flow · double-click to open</span>
          </div>

          {data.relationships.length === 0 && (
            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <div className="max-w-md rounded-2xl border border-line bg-white/95 p-6 text-center shadow-xl backdrop-blur">
                <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-violet-500 text-white shadow-lg">
                  <Sparkles className="size-5" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-navy-900">No relationships yet</h3>
                <p className="mt-1 text-[13px] text-navy-500">
                  {isAdmin
                    ? 'Let the AI read the indexed specifications, API docs and code and propose how these objects connect. You review and accept or reject every suggestion.'
                    : 'An admin can let the AI propose the graph from the documents, or relationships can be added manually.'}
                </p>
                {isAdmin && (
                  <Button className="mt-4" variant="primary" icon={Sparkles} loading={running} onClick={buildWithAI}>
                    Build graph with AI
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {selNode && <NodePanel object={selNode} data={data} objById={objById} onClose={() => setSelected(null)} onSelectEdge={(id) => setSelected({ kind: 'edge', id })} />}
        {selEdge && (
          <EdgePanel
            rel={selEdge}
            objById={objById}
            canEdit={canEdit}
            isAdmin={isAdmin}
            onClose={() => setSelected(null)}
            onEdit={() => setDialog({ relationship: selEdge, source: objById[selEdge.sourceId], target: objById[selEdge.targetId] })}
            onDelete={() => removeRel(selEdge)}
            onReview={(action) => review([selEdge.id], action)}
          />
        )}
        {showReview && (
          <ReviewPanel
            rels={pendingAI}
            objById={objById}
            onClose={() => setReviewOpen(false)}
            onReview={review}
            onFocus={(id) => setSelected({ kind: 'edge', id })}
          />
        )}
      </div>
      <RelationshipDialog
        open={!!dialog}
        onClose={() => setDialog(null)}
        onSaved={() => router.refresh()}
        isAdmin={isAdmin}
        source={dialog?.source}
        target={dialog?.target}
        relationship={dialog?.relationship}
        projectId={graphProjectId}
      />
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone = 'text-navy-800' }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/90 px-2.5 py-1 text-[11px] text-navy-500 shadow-sm backdrop-blur">
      <Icon className="size-3.5 text-navy-400" />
      <b className={clsx('font-semibold', tone)}>{value}</b> {label}
    </span>
  );
}

function LineSample({ color, dash, children }) {
  return (
    <span className="inline-flex items-center gap-1">
      <svg width="24" height="6">
        <line x1="0" y1="3" x2="24" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dash} />
      </svg>
      {children}
    </span>
  );
}

function RelRow({ r, other, dir, onSelect }) {
  return (
    <li>
      <button onClick={() => onSelect(r.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-canvas">
        <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold" style={{ color: REL_COLORS[r.type], background: `${REL_COLORS[r.type]}14` }}>
          {dir === 'out' ? `${r.type} →` : `← ${r.type}`}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-navy-900">{other?.name}</span>
        {isAI(r) && r.status !== 'VERIFIED' && <Sparkles className="size-3 shrink-0 text-amber-500" />}
        <StatusDot status={r.status} />
      </button>
    </li>
  );
}

function PanelShell({ title, onClose, children, wide }) {
  return (
    <aside className={clsx('flex shrink-0 flex-col border-l border-line bg-white', wide ? 'w-[380px]' : 'w-[330px]')}>
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">{title}</div>
        <button onClick={onClose} className="rounded p-1 text-navy-500 hover:bg-canvas" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </aside>
  );
}

function NodePanel({ object, data, objById, onClose, onSelectEdge }) {
  const outgoing = data.relationships.filter((r) => r.sourceId === object.id);
  const incoming = data.relationships.filter((r) => r.targetId === object.id);
  const docs = data.documents.filter((d) => d.technicalObjects.some((o) => o.id === object.id));
  const Icon = TYPE_ICON[object.type] || Box;
  const color = OBJECT_TYPES[object.type]?.color;
  return (
    <PanelShell
      onClose={onClose}
      title={
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg" style={{ background: `${color}16`, color }}>
            <Icon className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <ObjectTypeBadge type={object.type} />
            <div className="mt-1 break-all font-mono text-sm font-semibold text-navy-900">{object.name}</div>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-4 text-[13px]">
        <div className="flex flex-wrap gap-1.5">
          <VerificationBadge status={object.status} />
          {object.applications?.map((a) => (
            <Badge key={a.id}>{a.name}</Badge>
          ))}
        </div>
        {object.description && <p className="leading-relaxed text-navy-700">{object.description}</p>}
        <div className="flex gap-2">
          <Button size="sm" variant="primary" icon={ExternalLink} href={href.object(object.id)}>
            Open
          </Button>
          <Button size="sm" icon={Network} href={`${href.object(object.id)}#graph`}>
            Focus & trace
          </Button>
          <Button size="sm" icon={Sparkles} href={`/assistant?object=${object.id}`}>
            Ask AI
          </Button>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Outgoing ({outgoing.length})</div>
          <ul>
            {outgoing.map((r) => (
              <RelRow key={r.id} r={r} other={objById[r.targetId]} dir="out" onSelect={onSelectEdge} />
            ))}
          </ul>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Incoming ({incoming.length})</div>
          <ul>
            {incoming.map((r) => (
              <RelRow key={r.id} r={r} other={objById[r.sourceId]} dir="in" onSelect={onSelectEdge} />
            ))}
          </ul>
        </div>
        {docs.length > 0 && (
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Documentation</div>
            <ul className="space-y-1">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link href={href.document(d.id)} className="text-accent hover:underline">
                    {d.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </PanelShell>
  );
}

function EdgePanel({ rel, objById, canEdit, isAdmin, onClose, onEdit, onDelete, onReview }) {
  const s = objById[rel.sourceId];
  const t = objById[rel.targetId];
  const color = REL_COLORS[rel.type];
  return (
    <PanelShell onClose={onClose} title={<div className="text-sm font-semibold text-navy-900">Relationship</div>}>
      <div className="space-y-4 p-4 text-[13px]">
        <div className="rounded-xl border border-line bg-canvas/50 p-3">
          <Link href={href.object(s.id)} className="block break-all font-mono text-[12.5px] font-semibold text-navy-900 hover:text-accent">
            {s.name}
          </Link>
          <div className="my-2 flex items-center gap-2">
            <span className="h-px flex-1" style={{ background: color }} />
            <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold" style={{ color, background: `${color}14` }}>
              {rel.type}
            </span>
            <span className="h-px flex-1" style={{ background: color }} />
          </div>
          <Link href={href.object(t.id)} className="block break-all font-mono text-[12.5px] font-semibold text-navy-900 hover:text-accent">
            {t.name}
          </Link>
          <p className="mt-2 text-[11.5px] text-navy-500">{RELATIONSHIP_TYPES[rel.type]?.description}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <VerificationBadge status={rel.status} />
          <OriginBadge origin={rel.origin} />
        </div>
        {rel.description && (
          <div className={clsx('rounded-lg border p-3 text-[12.5px] leading-relaxed', isAI(rel) ? 'border-amber-200 bg-amber-50/60 text-amber-950' : 'border-line text-navy-700')}>
            {isAI(rel) && (
              <div className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-amber-700">
                {isCodeEvidence(rel) ? <FileText className="size-3" /> : <Sparkles className="size-3" />} {isCodeEvidence(rel) ? 'Found in code' : 'AI evidence'}
              </div>
            )}
            {rel.description}
          </div>
        )}
        {isAdmin && rel.status !== 'VERIFIED' && (
          <div className="flex gap-2">
            <Button size="sm" variant="primary" icon={Check} onClick={() => onReview('accept')}>
              Accept & verify
            </Button>
            <Button size="sm" variant="danger-ghost" icon={X} onClick={() => onReview('reject')}>
              Reject
            </Button>
          </div>
        )}
        {canEdit && (
          <div className="flex gap-2 border-t border-line pt-3">
            <Button size="sm" icon={Pencil} onClick={onEdit}>
              Edit
            </Button>
            {(isAdmin || rel.status !== 'VERIFIED') && (
              <Button size="sm" variant="danger-ghost" icon={Trash2} onClick={onDelete}>
                Delete
              </Button>
            )}
          </div>
        )}
      </div>
    </PanelShell>
  );
}

function ReviewPanel({ rels, objById, onClose, onReview, onFocus }) {
  const ids = rels.map((r) => r.id);
  return (
    <PanelShell
      wide
      onClose={onClose}
      title={
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-navy-900">
            <Sparkles className="size-4 text-amber-500" /> AI suggestions to review
          </div>
          <div className="text-[11.5px] text-navy-500">{rels.length} pending · accept to verify, reject to discard (remembered)</div>
        </div>
      }
    >
      <div className="sticky top-0 z-10 flex gap-2 border-b border-line bg-white px-4 py-2">
        <Button size="xs" variant="primary" icon={Check} onClick={() => confirm(`Accept and verify all ${rels.length} suggestions?`) && onReview(ids, 'accept')}>
          Accept all
        </Button>
        <Button size="xs" variant="danger-ghost" icon={X} onClick={() => confirm(`Reject all ${rels.length} suggestions?`) && onReview(ids, 'reject')}>
          Reject all
        </Button>
      </div>
      <ul className="space-y-2 p-3">
        {rels.map((r) => {
          const color = REL_COLORS[r.type];
          return (
            <li key={r.id} className="rounded-lg border border-line bg-white p-2.5 shadow-sm transition hover:border-accent/40">
              <button onClick={() => onFocus(r.id)} className="w-full text-left">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11.5px] font-semibold text-navy-900">
                  <span className="max-w-[140px] truncate">{objById[r.sourceId]?.name}</span>
                  <span className="rounded-full px-1.5 font-sans text-[9.5px] font-bold" style={{ color, background: `${color}14` }}>
                    {r.type}
                  </span>
                  <span className="max-w-[140px] truncate">{objById[r.targetId]?.name}</span>
                </div>
                <p className="mt-1 line-clamp-3 text-[11.5px] leading-snug text-navy-500">
                  <span className={clsx('mr-1 rounded px-1 text-[9.5px] font-semibold', isCodeEvidence(r) ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700')}>{isCodeEvidence(r) ? 'CODE' : 'AI'}</span>
                  {r.description?.replace(/^Code analysis: /, '').replace(/^AI \(\d+%\) from /, '')}
                </p>
              </button>
              <div className="mt-2 flex gap-1.5">
                <Button size="xs" variant="primary" icon={Check} onClick={() => onReview([r.id], 'accept')}>
                  Accept
                </Button>
                <Button size="xs" variant="ghost" icon={X} onClick={() => onReview([r.id], 'reject')}>
                  Reject
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </PanelShell>
  );
}
