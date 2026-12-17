'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { UploadCloud, X, FileText, CheckCircle2, AlertTriangle, Loader2, Upload } from 'lucide-react';
import clsx from 'clsx';
import { Button, Field, Input, Textarea, Select, ErrorNote, InfoNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { ACCEPTED_EXTENSIONS, DOCUMENT_CATEGORIES, href } from '@/lib/constants';
import { formatBytes } from '@/lib/format';

function extOk(name) {
  const lower = name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((e) => lower.endsWith(e));
}

export function UploadDialog({ open, onClose, projects, applications, allowedCategories, defaultProjectId, defaultApplicationId, defaultCategory, maxMb = 25 }) {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [drag, setDrag] = useState(false);
  const [projectId, setProjectId] = useState(defaultProjectId || projects[0]?.id || '');
  const [applicationId, setApplicationId] = useState(defaultApplicationId || '');
  const [category, setCategory] = useState(defaultCategory && allowedCategories.includes(defaultCategory) ? defaultCategory : allowedCategories[0] || 'OTHER');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [confidentiality, setConfidentiality] = useState('INTERNAL');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState(null);

  const apps = useMemo(() => applications.filter((a) => a.projectId === projectId), [applications, projectId]);

  function addFiles(list) {
    setError('');
    const incoming = Array.from(list);
    const bad = incoming.filter((f) => !extOk(f.name));
    const big = incoming.filter((f) => f.size > maxMb * 1024 * 1024);
    if (bad.length) setError(`Unsupported: ${bad.map((f) => f.name).join(', ')}`);
    else if (big.length) setError(`Over ${maxMb} MB: ${big.map((f) => f.name).join(', ')}`);
    const ok = incoming.filter((f) => extOk(f.name) && f.size <= maxMb * 1024 * 1024);
    setFiles((cur) => [...cur, ...ok.filter((f) => !cur.some((c) => c.name === f.name && c.size === f.size))].slice(0, 20));
  }

  function reset() {
    setFiles([]);
    setResults(null);
    setError('');
    setTitle('');
    setDescription('');
  }

  async function submit() {
    if (!files.length) return setError('Choose at least one file');
    setUploading(true);
    setError('');
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('projectId', projectId);
    if (applicationId) fd.append('applicationId', applicationId);
    fd.append('category', category);
    if (files.length === 1 && title.trim()) fd.append('title', title.trim());
    if (description.trim()) fd.append('description', description.trim());
    fd.append('confidentiality', confidentiality);
    try {
      const { results } = await apiFetch('/api/documents', { method: 'POST', body: fd });
      setResults(results);
      const ok = results.filter((r) => r.status === 'INDEXED').length;
      toast(`${ok} of ${results.length} file(s) indexed`, ok === results.length ? 'success' : 'error');
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }

  const close = () => {
    if (uploading) return;
    reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Upload knowledge"
      description="Files are stored in Supabase Storage, then text/code is extracted, chunked and indexed for search and AI."
      footer={
        results ? (
          <>
            <Button onClick={reset}>Upload more</Button>
            <Button variant="primary" onClick={close}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close} disabled={uploading}>
              Cancel
            </Button>
            <Button variant="primary" icon={Upload} onClick={submit} loading={uploading} disabled={!files.length}>
              {uploading ? 'Uploading & processing…' : `Upload ${files.length || ''} file${files.length === 1 ? '' : 's'}`}
            </Button>
          </>
        )
      }
    >
      {results ? (
        <ul className="space-y-2">
          {results.map((r) => (
            <li key={r.id} className="flex items-start gap-2 rounded-md border border-line px-3 py-2 text-[13px]">
              {r.status === 'INDEXED' ? <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-4 text-red-600" />}
              <div className="min-w-0 flex-1">
                <Link href={href.document(r.id)} className="font-medium text-navy-900 hover:text-accent" onClick={close}>
                  {r.title}
                </Link>
                <div className="text-xs text-navy-500">{r.status === 'INDEXED' ? 'Indexed' : `Failed: ${r.error}`}</div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={clsx(
              'flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors',
              drag ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-accent/60 hover:bg-canvas'
            )}
          >
            <UploadCloud className="size-7 text-accent" />
            <p className="mt-2 text-sm font-medium text-navy-900">Drop files here or click to browse</p>
            <p className="mt-1 text-xs text-navy-500">
              PDF, DOCX, XLSX, TXT, Markdown, JSON, XML, ABAP, JavaScript, ZIP · up to {maxMb} MB each · max 20 files
            </p>
            <input ref={inputRef} type="file" multiple accept={ACCEPTED_EXTENSIONS.join(',')} className="hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
          </div>
          {files.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {files.map((f, i) => (
                <li key={f.name + i} className="flex items-center gap-2 rounded-md bg-canvas px-2.5 py-1.5 text-[13px]">
                  <FileText className="size-4 text-navy-400" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-navy-400">{formatBytes(f.size)}</span>
                  <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-navy-400 hover:text-red-600" aria-label="Remove">
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {projects.length > 1 && (
              <Field label="Project" required>
                <Select value={projectId} onChange={(e) => (setProjectId(e.target.value), setApplicationId(''))}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Application">
              <Select value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
                <option value="">Project-wide</option>
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category" required>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {allowedCategories.map((c) => (
                  <option key={c} value={c}>
                    {DOCUMENT_CATEGORIES[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Visibility" hint="Restricted: only admins and you">
              <Select value={confidentiality} onChange={(e) => setConfidentiality(e.target.value)}>
                <option value="INTERNAL">Internal — all project members</option>
                <option value="RESTRICTED">Restricted</option>
              </Select>
            </Field>
            {files.length === 1 && (
              <Field label="Title" hint="Defaults to the file name" className="md:col-span-2">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={files[0].name.replace(/\.[^.]+$/, '')} />
              </Field>
            )}
            <Field label="Description" className="md:col-span-2">
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </div>
          {category === 'CODE' && (
            <InfoNote tone="amber">Only upload approved ABAP / UI5 exports. Source code is not sent to the AI provider unless an admin has approved it in Settings.</InfoNote>
          )}
          {uploading && (
            <div className="flex items-center gap-2 text-[13px] text-navy-600">
              <Loader2 className="size-4 animate-spin" /> Uploading, extracting and indexing — large files can take a minute.
            </div>
          )}
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </Modal>
  );
}

export function UploadButton(props) {
  const [open, setOpen] = useState(!!props.autoOpen);
  return (
    <>
      <Button variant="primary" icon={UploadCloud} onClick={() => setOpen(true)}>
        Upload
      </Button>
      <UploadDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
