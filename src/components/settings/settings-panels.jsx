'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bot, Database, HardDrive, KeyRound, Users, PlugZap, RefreshCw, Plus, Pencil, CheckCircle2, XCircle } from 'lucide-react';
import { Button, Card, CardHeader, CardBody, Field, Input, Select, Checkbox, ErrorNote, Badge, DetailRow, InfoNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { ROLES, ROLE_LABELS } from '@/lib/permissions';
import { formatDateTime } from '@/lib/format';
import { useJob, JobProgress } from '@/components/common/job-progress';

const Ok = ({ ok, children }) => (
  <span className={`inline-flex items-center gap-1 text-[13px] ${ok ? 'text-emerald-700' : 'text-red-600'}`}>
    {ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {children}
  </span>
);

export function AISettingsPanel({ settings, llm, embeddings }) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState({ model: settings.model || '', temperature: settings.temperature, maxSources: settings.maxSources, allowSourceCode: settings.allowSourceCode });
  const [models, setModels] = useState(null);
  const [test, setTest] = useState(null);
  const s = useSubmit();
  const m = useSubmit();
  const t = useSubmit();

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="LLM provider — Groq" icon={Bot} description="All AI calls are made server-side; the API key never reaches the browser." />
        <CardBody className="space-y-4">
          <dl>
            <DetailRow label="Provider">{llm.provider}</DetailRow>
            <DetailRow label="Base URL">
              <span className="font-mono text-xs">{llm.baseUrl}</span>
            </DetailRow>
            <DetailRow label="API key">{llm.hasKey ? <Ok ok>GROQ_API_KEY set (server)</Ok> : <Ok ok={false}>GROQ_API_KEY missing</Ok>}</DetailRow>
            <DetailRow label="Active model">{llm.model ? <span className="font-mono text-xs">{llm.model}</span> : <Ok ok={false}>No model — set GROQ_MODEL or choose below</Ok>}</DetailRow>
          </dl>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              s.run(async () => {
                await apiFetch('/api/settings/ai', { method: 'PUT', body: { ...form, temperature: Number(form.temperature), maxSources: Number(form.maxSources), model: form.model || null } });
                toast('AI settings saved');
                router.refresh();
              });
            }}
            className="space-y-4"
          >
            <Field label="Model override" hint="Leave empty to use GROQ_MODEL from the environment. Load the list to pick a currently supported model.">
              <div className="flex gap-2">
                {models ? (
                  <Select value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>
                    <option value="">— Use GROQ_MODEL —</option>
                    {models.map((mm) => (
                      <option key={mm.id} value={mm.id}>
                        {mm.id}
                        {mm.contextWindow ? ` (${Math.round(mm.contextWindow / 1000)}k ctx)` : ''}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="e.g. a model id from console.groq.com/docs/models" className="font-mono text-xs" />
                )}
                <Button
                  type="button"
                  icon={RefreshCw}
                  loading={m.loading}
                  onClick={() =>
                    m.run(async () => {
                      const r = await apiFetch('/api/settings/ai/models');
                      setModels(r.models);
                    })
                  }
                >
                  Load models
                </Button>
              </div>
            </Field>
            <ErrorNote>{m.error}</ErrorNote>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Temperature">
                <Input type="number" step="0.1" min="0" max="1.5" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} />
              </Field>
              <Field label="Max retrieved sources">
                <Input type="number" min="3" max="30" value={form.maxSources} onChange={(e) => setForm({ ...form, maxSources: e.target.value })} />
              </Field>
            </div>
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
              <Checkbox
                label="Allow sending source code to the AI provider"
                checked={form.allowSourceCode}
                onChange={(e) => setForm({ ...form, allowSourceCode: e.target.checked })}
              />
              <p className="mt-1 pl-6 text-xs text-amber-900">
                Only enable after company approval. When disabled, ABAP/UI5 code is described to the model by metadata (file, lines, object names) only.
              </p>
            </div>
            <ErrorNote>{s.error}</ErrorNote>
            <div className="flex justify-between">
              <Button
                type="button"
                icon={PlugZap}
                loading={t.loading}
                onClick={() =>
                  t.run(async () => {
                    setTest(await apiFetch('/api/settings/ai/test', { method: 'POST' }));
                  })
                }
              >
                Test connection
              </Button>
              <Button type="submit" variant="primary" loading={s.loading}>
                Save AI settings
              </Button>
            </div>
            {test && (
              <div className="space-y-1 rounded-md border border-line bg-canvas p-3 text-[13px]">
                <div>
                  LLM: {test.llm.ok ? <Ok ok>{`${test.llm.model} replied in ${test.llm.ms} ms`}</Ok> : <Ok ok={false}>{test.llm.error}</Ok>}
                </div>
                <div>
                  Embeddings: {test.embeddings.ok ? <Ok ok>{`${test.embeddings.model}, ${test.embeddings.dimensions} dimensions`}</Ok> : <Ok ok={false}>{test.embeddings.error}</Ok>}
                </div>
              </div>
            )}
            <ErrorNote>{t.error}</ErrorNote>
          </form>
        </CardBody>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader title="Embeddings & retrieval" icon={Database} description="Separate from Groq. Configure via environment variables." />
          <CardBody>
            <dl>
              <DetailRow label="Provider">{embeddings.provider}</DetailRow>
              <DetailRow label="Status">
                {embeddings.configured ? <Ok ok>Semantic search active (pgvector)</Ok> : <Badge>Not configured — keyword / full-text search only</Badge>}
              </DetailRow>
              <DetailRow label="Endpoint">{embeddings.baseUrl ? <span className="font-mono text-xs">{embeddings.baseUrl}</span> : null}</DetailRow>
              <DetailRow label="Model">{embeddings.model || null}</DetailRow>
              <DetailRow label="Dimensions">{embeddings.dimensions || null}</DetailRow>
            </dl>
            {embeddings.configured && (
              <InfoNote className="mt-3">Documents indexed before embeddings were configured must be re-processed (Retry/Re-process) to become semantically searchable.</InfoNote>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export function PlatformStatus({ storage, auth, database }) {
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader title="File storage" icon={HardDrive} />
        <CardBody>
          <dl>
            <DetailRow label="Provider">{storage.provider === 'supabase' ? 'Supabase Storage' : 'Local disk (development)'}</DetailRow>
            <DetailRow label="Bucket">{storage.bucket}</DetailRow>
            <DetailRow label="Status">{storage.configured ? <Ok ok>Configured</Ok> : <Ok ok={false}>Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY</Ok>}</DetailRow>
          </dl>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Authentication" icon={KeyRound} />
        <CardBody>
          <dl>
            <DetailRow label="Provider">{auth.provider === 'supabase' ? 'Supabase Auth' : 'Local accounts (bcrypt)'}</DetailRow>
            <DetailRow label="Session">Signed HTTP-only cookie, 12h</DetailRow>
          </dl>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Database" icon={Database} />
        <CardBody>
          <dl>
            <DetailRow label="Engine">PostgreSQL + pgvector</DetailRow>
            <DetailRow label="Host">
              <span className="font-mono text-xs">{database.host}</span>
            </DetailRow>
          </dl>
        </CardBody>
      </Card>
    </div>
  );
}

export function UsersPanel({ users, projects, currentUserId, authProvider }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const s = useSubmit();

  function open(u) {
    setEditing(u || 'new');
    setForm(
      u
        ? { name: u.name, role: u.role, active: u.active, password: '', projectIds: u.memberships.map((m) => m.projectId) }
        : { email: '', name: '', role: 'VIEWER', password: '', projectIds: projects.map((p) => p.id) }
    );
    s.setError('');
  }

  function save() {
    s.run(async () => {
      const body = { ...form };
      if (!body.password) delete body.password;
      if (editing === 'new') await apiFetch('/api/users', { method: 'POST', body });
      else await apiFetch(`/api/users/${editing.id}`, { method: 'PATCH', body });
      toast(editing === 'new' ? 'User created' : 'User updated');
      setEditing(null);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader
        title="Users & roles"
        icon={Users}
        description="Roles are enforced on every API call. Project membership controls which knowledge a user (and the AI on their behalf) can read."
        actions={
          <Button size="sm" variant="primary" icon={Plus} onClick={() => open(null)}>
            Add user
          </Button>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[13px]">
          <thead className="border-b border-line bg-canvas/60 text-xs text-navy-500">
            <tr>
              <th className="px-5 py-2.5 font-medium">User</th>
              <th className="px-3 py-2.5 font-medium">Role</th>
              <th className="px-3 py-2.5 font-medium">Projects</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 font-medium">Last login</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-5 py-2.5">
                  <div className="font-medium text-navy-900">{u.name}</div>
                  <div className="text-xs text-navy-500">{u.email}</div>
                </td>
                <td className="px-3 py-2.5">
                  <Badge tone={u.role === 'ADMIN' ? 'navy' : 'blue'}>{ROLE_LABELS[u.role]}</Badge>
                </td>
                <td className="px-3 py-2.5 text-xs text-navy-600">
                  {u.role === 'ADMIN' ? 'All (admin)' : projects.filter((p) => u.memberships.some((m) => m.projectId === p.id)).map((p) => p.key).join(', ') || '—'}
                </td>
                <td className="px-3 py-2.5">{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}</td>
                <td className="px-3 py-2.5 text-xs text-navy-500">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</td>
                <td className="px-3 py-2.5 text-right">
                  <Button size="xs" variant="ghost" icon={Pencil} onClick={() => open(u)}>
                    Edit
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add user' : `Edit ${editing?.email}`}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button variant="primary" loading={s.loading} onClick={save}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {editing === 'new' && (
            <Field label="Email" required>
              <Input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          )}
          <Field label="Name" required>
            <Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} disabled={editing !== 'new' && editing?.id === currentUserId}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
          {authProvider === 'local' && (
            <Field label={editing === 'new' ? 'Password' : 'New password'} hint={editing === 'new' ? 'At least 8 characters' : 'Leave empty to keep the current password'} required={editing === 'new'}>
              <Input type="password" value={form.password || ''} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
            </Field>
          )}
          <Field label="Project access">
            <div className="space-y-1.5">
              {projects.map((p) => (
                <Checkbox
                  key={p.id}
                  label={p.name}
                  checked={form.projectIds?.includes(p.id) || false}
                  onChange={(e) => setForm({ ...form, projectIds: e.target.checked ? [...form.projectIds, p.id] : form.projectIds.filter((x) => x !== p.id) })}
                />
              ))}
            </div>
          </Field>
          {editing !== 'new' && editing?.id !== currentUserId && <Checkbox label="Active" checked={!!form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
          <ErrorNote>{s.error}</ErrorNote>
        </div>
      </Modal>
    </Card>
  );
}

export function DemoDataPanel({ hasDemo }) {
  const router = useRouter();
  const { toast } = useToast();
  const [buildGraph, setBuildGraph] = useState(true);
  const [removing, setRemoving] = useState(false);
  const { job, setJob, running } = useJob('demo-data', {
    onDone: (j) => {
      toast(j.status === 'done' ? 'Demo data loaded' : `Demo load failed: ${j.message}`, j.status === 'done' ? 'success' : 'error');
      router.refresh();
    },
  });

  async function load() {
    if (!confirm('Load the rich MDEW demo dataset?\n\nExisting DEMO-labelled content (demo objects, processes, specs and [DEMO] documents) is replaced. Verified content is not touched.')) return;
    try {
      const { job: j } = await apiFetch('/api/admin/demo-data', { method: 'POST', body: { buildGraph } });
      setJob(j);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function remove() {
    if (!confirm('Remove all DEMO-labelled content (objects, relationships, processes, specs and [DEMO] documents)?')) return;
    setRemoving(true);
    try {
      const { removed } = await apiFetch('/api/admin/demo-data', { method: 'DELETE' });
      toast(`Removed ${removed.objects} objects, ${removed.documents} documents, ${removed.processes} processes`);
      router.refresh();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Demo dataset"
        icon={Database}
        description="Fills MDEW Inbound & Outbound with rich, clearly-labelled DEMO content for showcases: UI5 apps, OData services and APIs, ABAP classes, function modules, BAPIs, tables with fields, process flows, functional/technical specs and 14 indexed documents (specs, API guides, test cases, troubleshooting, field mappings, ABAP and UI5 sources)."
      />
      <CardBody className="space-y-3">
        <InfoNote>
          Everything is marked <b>DEMO</b> and documents are titled <b>[DEMO]</b>. It uses standard SAP objects (LIKP, EKPO, BAPI_GOODSMVT_CREATE …) plus ZDEMO_* custom objects — it is not real Maventic logic.
        </InfoNote>
        <Checkbox label="Afterwards, let the AI build the relationship graph by reading the documents and code" checked={buildGraph} onChange={(e) => setBuildGraph(e.target.checked)} />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={Database} loading={running} onClick={load}>
            {hasDemo ? 'Reload demo dataset' : 'Load demo dataset'}
          </Button>
          {hasDemo && (
            <Button variant="danger-ghost" loading={removing} disabled={running} onClick={remove}>
              Remove demo data
            </Button>
          )}
          <Button href="/technical/graph" icon={PlugZap}>
            Open relationship graph
          </Button>
        </div>
        <JobProgress job={job} />
      </CardBody>
    </Card>
  );
}
