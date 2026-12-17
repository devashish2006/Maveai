'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, FileJson, Download } from 'lucide-react';
import { Button, Card, CardHeader, CardBody, Field, Select, Textarea, ErrorNote, InfoNote } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';

const EXAMPLE = `{
  "objects": [
    { "name": "ZUI5_EXAMPLE_APP", "type": "UI5_APPLICATION", "applications": ["inbound"] },
    { "name": "ExampleController", "type": "UI5_CONTROLLER", "applications": ["inbound"] },
    { "name": "Z_EXAMPLE_SRV", "type": "ODATA_SERVICE", "applications": ["inbound"],
      "api": { "endpoint": "/sap/opu/odata/sap/Z_EXAMPLE_SRV/ItemSet", "httpMethod": "GET" } },
    { "name": "Z_EXAMPLE_FM", "type": "FUNCTION_MODULE", "applications": ["inbound"] },
    { "name": "ZEXAMPLE_TAB", "type": "SAP_TABLE", "applications": ["inbound"],
      "fields": [ { "name": "MANDT", "isKey": true, "dataType": "CLNT", "length": 3 } ] }
  ],
  "relationships": [
    { "source": { "type": "UI5_CONTROLLER", "name": "ExampleController" }, "target": { "type": "UI5_APPLICATION", "name": "ZUI5_EXAMPLE_APP" }, "type": "BELONGS_TO" },
    { "source": { "type": "UI5_CONTROLLER", "name": "ExampleController" }, "target": { "type": "ODATA_SERVICE", "name": "Z_EXAMPLE_SRV" }, "type": "CALLS" },
    { "source": { "type": "ODATA_SERVICE", "name": "Z_EXAMPLE_SRV" }, "target": { "type": "FUNCTION_MODULE", "name": "Z_EXAMPLE_FM" }, "type": "INVOKES" },
    { "source": { "type": "FUNCTION_MODULE", "name": "Z_EXAMPLE_FM" }, "target": { "type": "SAP_TABLE", "name": "ZEXAMPLE_TAB" }, "type": "READS" }
  ]
}`;

export function ImportForm({ projects }) {
  const router = useRouter();
  const { toast } = useToast();
  const [projectKey, setProjectKey] = useState(projects[0]?.key || '');
  const [markAs, setMarkAs] = useState('UNVERIFIED');
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const s = useSubmit();

  async function loadFile(e) {
    const f = e.target.files?.[0];
    if (f) setText(await f.text());
    e.target.value = '';
  }

  function submit() {
    setResult(null);
    s.run(async () => {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('The import must be valid JSON');
      }
      const { stats } = await apiFetch('/api/relationships/import', { method: 'POST', body: { ...parsed, projectKey, markAs } });
      setResult(stats);
      toast(`Imported ${stats.objectsCreated + stats.objectsUpdated} objects, ${stats.relationshipsCreated} relationships`);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <Card>
        <CardHeader title="Import JSON" icon={FileJson} />
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project">
              <Select value={projectKey} onChange={(e) => setProjectKey(e.target.value)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.key}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mark new objects & relationships as">
              <Select value={markAs} onChange={(e) => setMarkAs(e.target.value)}>
                <option value="UNVERIFIED">Unverified (imported, not yet reviewed)</option>
                <option value="VERIFIED">Verified (approved export)</option>
                <option value="DEMO">Demo (sample data)</option>
              </Select>
            </Field>
          </div>
          <Field label="JSON" hint="Paste the export or load a .json file. See the format on the right.">
            <Textarea rows={16} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-xs" spellCheck={false} />
          </Field>
          <ErrorNote>{s.error}</ErrorNote>
          {result && (
            <InfoNote>
              Created {result.objectsCreated} and updated {result.objectsUpdated} objects; created {result.relationshipsCreated} relationships ({result.relationshipsSkipped} already existed).
              {result.errors.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-red-700">
                  {result.errors.slice(0, 10).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </InfoNote>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium text-navy-900 shadow-sm hover:bg-canvas">
              <Upload className="size-4" /> Load file
              <input type="file" accept=".json,application/json" className="hidden" onChange={loadFile} />
            </label>
            <Button variant="primary" onClick={submit} loading={s.loading} disabled={!text.trim()}>
              Import
            </Button>
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title="Format"
          actions={
            <Button size="xs" icon={Download} onClick={() => setText(EXAMPLE)}>
              Use template
            </Button>
          }
        />
        <CardBody>
          <p className="mb-2 text-xs text-navy-500">
            Object types: UI5_APPLICATION, UI5_VIEW, UI5_CONTROLLER, UI5_MODEL, DATA_PROVIDER, API, ODATA_SERVICE, FUNCTION_MODULE, ABAP_PROGRAM, ABAP_CLASS, BAPI, SAP_TABLE,
            SAP_STRUCTURE. Relationship types: CALLS, INVOKES, READS, UPDATES, USES, BELONGS_TO, DESCRIBES. <b>applications</b> are application slugs.
          </p>
          <pre className="max-h-[480px] overflow-auto rounded-md bg-navy-900 p-3 text-[11px] leading-relaxed text-blue-50">{EXAMPLE}</pre>
          <p className="mt-2 text-xs text-navy-500">
            The template uses placeholder names only. A larger demo file is in <code>samples/demo-technical-import.json</code>.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
