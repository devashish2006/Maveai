'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, ClipboardPaste, Save } from 'lucide-react';
import { Button, Card, CardHeader, CardBody, Field, Input, Textarea, Select, Checkbox, ErrorNote, InfoNote } from '@/components/ui';
import { MultiSelect } from '@/components/ui/multi-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { OBJECT_TYPES, OBJECT_TYPE_KEYS, VERIFICATION, HTTP_METHODS, DOCUMENT_CATEGORIES } from '@/lib/constants';

const API_TYPES = ['API', 'ODATA_SERVICE'];
const TABLE_TYPES = ['SAP_TABLE', 'SAP_STRUCTURE'];
const FM_TYPES = ['FUNCTION_MODULE', 'BAPI'];
const CODE_TYPES = ['FUNCTION_MODULE', 'BAPI', 'ABAP_PROGRAM', 'ABAP_CLASS', 'UI5_VIEW', 'UI5_CONTROLLER', 'DATA_PROVIDER', 'UI5_MODEL'];
const PARAM_KINDS = [
  ['importing', 'Importing'],
  ['exporting', 'Exporting'],
  ['changing', 'Changing'],
  ['tables', 'Tables'],
];

const META_HINTS = {
  UI5_APPLICATION: '{\n  "namespace": "",\n  "models": [],\n  "routes": []\n}',
  UI5_VIEW: '{\n  "viewType": "XML",\n  "route": ""\n}',
  UI5_CONTROLLER: '{\n  "methods": []\n}',
  UI5_MODEL: '{\n  "modelType": "ODataModel | JSONModel",\n  "serviceUrl": ""\n}',
  DATA_PROVIDER: '{\n  "methods": []\n}',
  ABAP_CLASS: '{\n  "methods": [],\n  "interfaces": []\n}',
  ABAP_PROGRAM: '{\n  "transactionCode": ""\n}',
};

function emptyField() {
  return { name: '', isKey: false, dataElement: '', dataType: '', length: '', decimals: '', description: '', checkTable: '' };
}
function emptyParam() {
  return { name: '', type: '', optional: false, description: '' };
}

export function ObjectForm({ object, projects, applications, processes, documents, defaults = {}, isAdmin }) {
  const router = useRouter();
  const { toast } = useToast();
  const editing = !!object;
  const s = useSubmit();

  const [form, setForm] = useState(() => ({
    projectId: object?.projectId || defaults.projectId || projects[0]?.id || '',
    type: object?.type || (OBJECT_TYPE_KEYS.includes(defaults.type) ? defaults.type : 'FUNCTION_MODULE'),
    name: object?.name || '',
    description: object?.description || '',
    packageName: object?.packageName || '',
    version: object?.version || '1.0',
    status: object?.status || 'UNVERIFIED',
    sourceCode: object?.sourceCode || '',
    applicationIds: object?.applications?.map((a) => a.id) || (defaults.applicationId ? [defaults.applicationId] : []),
    processIds: object?.processes?.map((p) => p.id) || [],
    documentIds: object?.documents?.map((d) => d.id) || [],
  }));
  const [api, setApi] = useState(() => ({
    endpoint: object?.api?.endpoint || '',
    httpMethod: object?.api?.httpMethod || 'GET',
    serviceName: object?.api?.serviceName || '',
    entitySet: object?.api?.entitySet || '',
    requestPayload: object?.api?.requestPayload || '',
    responsePayload: object?.api?.responsePayload || '',
    authentication: object?.api?.authentication || '',
  }));
  const [table, setTable] = useState(() => ({
    tableClass: object?.sapTable?.tableClass || '',
    deliveryClass: object?.sapTable?.deliveryClass || '',
    isStandard: object?.sapTable?.isStandard ?? false,
  }));
  const [fields, setFields] = useState(() =>
    (object?.sapTable?.fields || []).map((f) => ({
      ...emptyField(),
      ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v ?? ''])),
    }))
  );
  const meta = object?.metadata || {};
  const [fm, setFm] = useState(() => ({
    functionGroup: meta.functionGroup || '',
    remoteEnabled: !!meta.remoteEnabled,
    importing: meta.importing || [],
    exporting: meta.exporting || [],
    changing: meta.changing || [],
    tables: meta.tables || [],
    exceptions: meta.exceptions || [],
  }));
  const [metaJson, setMetaJson] = useState(() => (object?.metadata && !FM_TYPES.includes(object.type) ? JSON.stringify(object.metadata, null, 2) : ''));

  const t = form.type;
  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e });

  const projApps = useMemo(() => applications.filter((a) => a.projectId === form.projectId), [applications, form.projectId]);
  const appOptions = projApps.map((a) => ({ value: a.id, label: a.name }));
  const procOptions = processes.filter((p) => p.application.projectId === form.projectId).map((p) => ({ value: p.id, label: p.name, hint: p.application.name }));
  const docOptions = documents.filter((d) => d.projectId === form.projectId).map((d) => ({ value: d.id, label: d.title, hint: DOCUMENT_CATEGORIES[d.category] }));

  function pasteFields() {
    const text = prompt('Paste rows copied from Excel/SE11 (tab-separated):\nFIELD  KEY(X)  DATA ELEMENT  TYPE  LENGTH  DECIMALS  DESCRIPTION');
    if (!text) return;
    const rows = text
      .split(/\r?\n/)
      .map((l) => l.split('\t'))
      .filter((c) => c[0]?.trim());
    setFields((fs) => [
      ...fs,
      ...rows.map((c) => ({
        ...emptyField(),
        name: c[0].trim(),
        isKey: /^(x|true|yes|1)$/i.test((c[1] || '').trim()),
        dataElement: (c[2] || '').trim(),
        dataType: (c[3] || '').trim(),
        length: (c[4] || '').trim(),
        decimals: (c[5] || '').trim(),
        description: (c[6] || '').trim(),
      })),
    ]);
  }

  function buildBody() {
    const body = { ...form };
    if (!isAdmin) delete body.status;
    if (editing) delete body.projectId;
    if (API_TYPES.includes(t)) body.api = api;
    if (TABLE_TYPES.includes(t)) {
      body.table = table;
      body.fields = fields
        .filter((f) => f.name.trim())
        .map((f, i) => ({
          name: f.name.trim(),
          position: i,
          isKey: !!f.isKey,
          dataElement: f.dataElement || null,
          dataType: f.dataType || null,
          length: f.length === '' || f.length == null ? null : Number(f.length),
          decimals: f.decimals === '' || f.decimals == null ? null : Number(f.decimals),
          description: f.description || null,
          checkTable: f.checkTable || null,
        }));
    }
    if (FM_TYPES.includes(t)) {
      const clean = (arr) => arr.filter((p) => p.name.trim());
      body.metadata = {
        functionGroup: fm.functionGroup,
        remoteEnabled: fm.remoteEnabled,
        importing: clean(fm.importing),
        exporting: clean(fm.exporting),
        changing: clean(fm.changing),
        tables: clean(fm.tables),
        exceptions: fm.exceptions.filter((x) => x.name.trim()),
      };
    } else if (metaJson.trim()) {
      try {
        body.metadata = JSON.parse(metaJson);
      } catch {
        throw new Error('Metadata must be valid JSON');
      }
    } else {
      body.metadata = null;
    }
    if (!CODE_TYPES.includes(t)) body.sourceCode = null;
    return body;
  }

  function submit(e) {
    e.preventDefault();
    s.run(async () => {
      const body = buildBody();
      if (editing) {
        await apiFetch(`/api/objects/${object.id}`, { method: 'PATCH', body });
        toast(isAdmin ? 'Object saved' : 'Change saved as a suggestion for admin review');
        router.push(`/technical/${object.id}`);
      } else {
        const { object: created } = await apiFetch('/api/objects', { method: 'POST', body });
        toast(isAdmin ? 'Object created' : 'Object created as a suggestion for admin review');
        router.push(`/technical/${created.id}`);
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {!isAdmin && (
        <InfoNote tone="amber">Your changes are saved with status “Suggested” until an admin verifies them.</InfoNote>
      )}
      <Card>
        <CardHeader title="Object" description="Identity and classification of the technical object." />
        <CardBody className="grid gap-4 md:grid-cols-2">
          {!editing && projects.length > 1 && (
            <Field label="Project" required>
              <Select value={form.projectId} onChange={set('projectId')}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Object type" required>
            <Select value={form.type} onChange={set('type')}>
              {OBJECT_TYPE_KEYS.map((k) => (
                <option key={k} value={k}>
                  {OBJECT_TYPES[k].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Name" required hint="Exact technical name, e.g. the FM / table / service name">
            <Input value={form.name} onChange={set('name')} required className="font-mono" maxLength={200} />
          </Field>
          <Field label="Package / namespace">
            <Input value={form.packageName} onChange={set('packageName')} className="font-mono" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Version">
              <Input value={form.version} onChange={set('version')} />
            </Field>
            {isAdmin && (
              <Field label="Status">
                <Select value={form.status} onChange={set('status')}>
                  {Object.entries(VERIFICATION).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <Field label="Description" className="md:col-span-2">
            <Textarea rows={3} value={form.description} onChange={set('description')} />
          </Field>
        </CardBody>
      </Card>

      {API_TYPES.includes(t) && (
        <Card>
          <CardHeader title="API details" description="Endpoint, method and payloads." />
          <CardBody className="grid gap-4 md:grid-cols-[140px_1fr]">
            <Field label="Method" required>
              <Select value={api.httpMethod} onChange={(e) => setApi({ ...api, httpMethod: e.target.value })}>
                {HTTP_METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
            <Field label="Endpoint" required hint="e.g. /sap/opu/odata/sap/<SERVICE>/<EntitySet>">
              <Input value={api.endpoint} onChange={(e) => setApi({ ...api, endpoint: e.target.value })} required className="font-mono" />
            </Field>
            <Field label="Service name">
              <Input value={api.serviceName} onChange={(e) => setApi({ ...api, serviceName: e.target.value })} className="font-mono" />
            </Field>
            <Field label="Entity set">
              <Input value={api.entitySet} onChange={(e) => setApi({ ...api, entitySet: e.target.value })} className="font-mono" />
            </Field>
            <Field label="Request payload" className="md:col-span-2">
              <Textarea rows={6} value={api.requestPayload} onChange={(e) => setApi({ ...api, requestPayload: e.target.value })} className="font-mono text-xs" />
            </Field>
            <Field label="Response payload" className="md:col-span-2">
              <Textarea rows={6} value={api.responsePayload} onChange={(e) => setApi({ ...api, responsePayload: e.target.value })} className="font-mono text-xs" />
            </Field>
            <Field label="Authentication" className="md:col-span-2">
              <Input value={api.authentication} onChange={(e) => setApi({ ...api, authentication: e.target.value })} />
            </Field>
          </CardBody>
        </Card>
      )}

      {TABLE_TYPES.includes(t) && (
        <Card>
          <CardHeader
            title="Table definition"
            description="Fields, data types and keys. Check table = foreign-key relationship to another table."
            actions={
              <>
                <Button type="button" size="sm" icon={ClipboardPaste} onClick={pasteFields}>
                  Paste rows
                </Button>
                <Button type="button" size="sm" icon={Plus} onClick={() => setFields([...fields, emptyField()])}>
                  Add field
                </Button>
              </>
            }
          />
          <CardBody className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Table class">
                <Input value={table.tableClass} onChange={(e) => setTable({ ...table, tableClass: e.target.value })} placeholder="TRANSP / INTTAB / VIEW" />
              </Field>
              <Field label="Delivery class">
                <Input value={table.deliveryClass} onChange={(e) => setTable({ ...table, deliveryClass: e.target.value })} placeholder="A / C / L …" />
              </Field>
              <div className="flex items-end pb-2">
                <Checkbox label="Standard SAP table" checked={table.isStandard} onChange={(e) => setTable({ ...table, isStandard: e.target.checked })} />
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[900px] text-[12px]">
                <thead className="bg-canvas text-left text-navy-500">
                  <tr>
                    {['Field', 'Key', 'Data element', 'Type', 'Len', 'Dec', 'Description', 'Check table', ''].map((h) => (
                      <th key={h} className="px-2 py-1.5 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-3 py-4 text-center text-navy-400">
                        No fields yet — add or paste fields.
                      </td>
                    </tr>
                  )}
                  {fields.map((f, i) => {
                    const upd = (k, v) => setFields(fields.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
                    const cell = 'h-7 w-full rounded border border-line px-1.5 font-mono focus:border-accent focus:outline-none';
                    return (
                      <tr key={i} className="border-t border-line">
                        <td className="px-1 py-1"><input className={cell} value={f.name} onChange={(e) => upd('name', e.target.value)} /></td>
                        <td className="px-1 py-1 text-center"><input type="checkbox" checked={!!f.isKey} onChange={(e) => upd('isKey', e.target.checked)} /></td>
                        <td className="px-1 py-1"><input className={cell} value={f.dataElement} onChange={(e) => upd('dataElement', e.target.value)} /></td>
                        <td className="px-1 py-1"><input className={cell} value={f.dataType} onChange={(e) => upd('dataType', e.target.value)} /></td>
                        <td className="w-16 px-1 py-1"><input className={cell} type="number" min={0} value={f.length} onChange={(e) => upd('length', e.target.value)} /></td>
                        <td className="w-14 px-1 py-1"><input className={cell} type="number" min={0} value={f.decimals} onChange={(e) => upd('decimals', e.target.value)} /></td>
                        <td className="px-1 py-1"><input className={cell + ' font-sans'} value={f.description} onChange={(e) => upd('description', e.target.value)} /></td>
                        <td className="px-1 py-1"><input className={cell} value={f.checkTable} onChange={(e) => upd('checkTable', e.target.value)} /></td>
                        <td className="px-1 py-1">
                          <button type="button" onClick={() => setFields(fields.filter((_, j) => j !== i))} className="rounded p-1 text-red-500 hover:bg-red-50" aria-label="Remove field">
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      {FM_TYPES.includes(t) && (
        <Card>
          <CardHeader title="Interface" description="Parameters and exceptions of the function module." />
          <CardBody className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Function group">
                <Input value={fm.functionGroup} onChange={(e) => setFm({ ...fm, functionGroup: e.target.value })} className="font-mono" />
              </Field>
              <div className="flex items-end pb-2">
                <Checkbox label="Remote-enabled (RFC)" checked={fm.remoteEnabled} onChange={(e) => setFm({ ...fm, remoteEnabled: e.target.checked })} />
              </div>
            </div>
            {PARAM_KINDS.map(([k, label]) => (
              <ParamEditor key={k} label={`${label} parameters`} rows={fm[k]} onChange={(rows) => setFm({ ...fm, [k]: rows })} />
            ))}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[13px] font-medium text-navy-800">Exceptions</span>
                <Button type="button" size="xs" icon={Plus} onClick={() => setFm({ ...fm, exceptions: [...fm.exceptions, { name: '', description: '' }] })}>
                  Add
                </Button>
              </div>
              {fm.exceptions.map((x, i) => (
                <div key={i} className="mb-1.5 flex gap-2">
                  <Input value={x.name} placeholder="NAME" className="h-8 w-52 font-mono text-xs" onChange={(e) => setFm({ ...fm, exceptions: fm.exceptions.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} />
                  <Input value={x.description} placeholder="Description" className="h-8 text-xs" onChange={(e) => setFm({ ...fm, exceptions: fm.exceptions.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)) })} />
                  <button type="button" onClick={() => setFm({ ...fm, exceptions: fm.exceptions.filter((_, j) => j !== i) })} className="rounded p-1 text-red-500 hover:bg-red-50" aria-label="Remove">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {!FM_TYPES.includes(t) && !API_TYPES.includes(t) && !TABLE_TYPES.includes(t) && (
        <Card>
          <CardHeader title="Metadata (JSON)" description="Optional structured metadata, e.g. UI5 models, routes, class methods." />
          <CardBody>
            <Textarea rows={7} value={metaJson} onChange={(e) => setMetaJson(e.target.value)} placeholder={META_HINTS[t] || '{ }'} className="font-mono text-xs" />
          </CardBody>
        </Card>
      )}

      {CODE_TYPES.includes(t) && (
        <Card>
          <CardHeader title="Source code" description="Paste approved source or an excerpt. Full files can be uploaded in the Knowledge Library (category Code) and are linked automatically by name." />
          <CardBody>
            <Textarea rows={14} value={form.sourceCode} onChange={set('sourceCode')} className="font-mono text-xs" spellCheck={false} />
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Context" description="Applications, business processes and documentation this object belongs to." />
        <CardBody className="grid gap-4 lg:grid-cols-3">
          <Field label="Applications" hint="APIs and tables can be shared across applications">
            <MultiSelect options={appOptions} value={form.applicationIds} onChange={set('applicationIds')} />
          </Field>
          <Field label="Business processes">
            <MultiSelect options={procOptions} value={form.processIds} onChange={set('processIds')} emptyText="No processes" />
          </Field>
          <Field label="Documentation">
            <MultiSelect options={docOptions} value={form.documentIds} onChange={set('documentIds')} emptyText="No documents" />
          </Field>
        </CardBody>
      </Card>

      <ErrorNote>{s.error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Button type="button" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" icon={Save} loading={s.loading}>
          {editing ? 'Save changes' : 'Create object'}
        </Button>
      </div>
    </form>
  );
}

function ParamEditor({ label, rows, onChange }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[13px] font-medium text-navy-800">{label}</span>
        <Button type="button" size="xs" icon={Plus} onClick={() => onChange([...rows, emptyParam()])}>
          Add
        </Button>
      </div>
      {rows.length === 0 && <p className="text-xs text-navy-400">None</p>}
      {rows.map((p, i) => {
        const upd = (k, v) => onChange(rows.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
        return (
          <div key={i} className="mb-1.5 grid grid-cols-[180px_180px_auto_1fr_auto] items-center gap-2">
            <Input value={p.name} placeholder="IV_NAME" className="h-8 font-mono text-xs" onChange={(e) => upd('name', e.target.value)} />
            <Input value={p.type} placeholder="TYPE / LIKE" className="h-8 font-mono text-xs" onChange={(e) => upd('type', e.target.value)} />
            <label className="flex items-center gap-1 text-xs text-navy-600">
              <input type="checkbox" checked={!!p.optional} onChange={(e) => upd('optional', e.target.checked)} /> Optional
            </label>
            <Input value={p.description} placeholder="Description" className="h-8 text-xs" onChange={(e) => upd('description', e.target.value)} />
            <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="rounded p-1 text-red-500 hover:bg-red-50" aria-label="Remove">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
