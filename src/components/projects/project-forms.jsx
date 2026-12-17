'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Pencil } from 'lucide-react';
import { Button, Field, Input, Textarea, ErrorNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';

export function CreateProjectButton() {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ key: '', name: '', description: '' });
  const s = useSubmit();
  const submit = (e) => {
    e.preventDefault();
    s.run(async () => {
      const { project } = await apiFetch('/api/projects', { method: 'POST', body: form });
      toast(`Project ${project.key} created`);
      setOpen(false);
      router.push(`/projects/${project.key}`);
      router.refresh();
    });
  };
  return (
    <>
      <Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>
        New project
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="New project">
        <form id="create-project" onSubmit={submit} className="space-y-4">
          <Field label="Key" required hint="Short identifier, e.g. MDEW">
            <Input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} required maxLength={20} />
          </Field>
          <Field label="Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Description">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <ErrorNote>{s.error}</ErrorNote>
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="create-project" loading={s.loading}>
            Create
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function EditProjectButton({ project }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: project.name, description: project.description || '' });
  const s = useSubmit();
  const submit = (e) => {
    e.preventDefault();
    s.run(async () => {
      await apiFetch(`/api/projects/${project.id}`, { method: 'PATCH', body: form });
      toast('Project updated');
      setOpen(false);
      router.refresh();
    });
  };
  return (
    <>
      <Button icon={Pencil} onClick={() => setOpen(true)}>
        Edit project
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit project">
        <form id="edit-project" onSubmit={submit} className="space-y-4">
          <Field label="Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Description">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <ErrorNote>{s.error}</ErrorNote>
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="edit-project" loading={s.loading}>
            Save
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function CreateApplicationButton({ projectId }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', description: '' });
  const s = useSubmit();
  const submit = (e) => {
    e.preventDefault();
    s.run(async () => {
      await apiFetch('/api/applications', { method: 'POST', body: { ...form, projectId } });
      toast('Application created');
      setOpen(false);
      setForm({ name: '', slug: '', description: '' });
      router.refresh();
    });
  };
  return (
    <>
      <Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>
        New application
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="New application">
        <form id="create-app" onSubmit={submit} className="space-y-4">
          <Field label="Name" required>
            <Input
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })
              }
              required
            />
          </Field>
          <Field label="URL slug" required hint="Lowercase letters, numbers and dashes">
            <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required />
          </Field>
          <Field label="Description">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <ErrorNote>{s.error}</ErrorNote>
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="create-app" loading={s.loading}>
            Create
          </Button>
        </div>
      </Modal>
    </>
  );
}

