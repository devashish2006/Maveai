'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button, Field, Input, Textarea, Select, ErrorNote } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';

export function CreateProcessButton({ applications, defaultApplicationId }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ applicationId: defaultApplicationId || applications[0]?.id || '', name: '', purpose: '', overview: '' });
  const s = useSubmit();
  const submit = (e) => {
    e.preventDefault();
    s.run(async () => {
      const { process } = await apiFetch('/api/processes', { method: 'POST', body: form });
      toast('Process created');
      setOpen(false);
      router.push(`/processes/${process.id}`);
    });
  };
  return (
    <>
      <Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>
        New process
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="New business process" description="You can add, connect and describe steps after creating it.">
        <form id="create-process" onSubmit={submit} className="space-y-4">
          {!defaultApplicationId && (
            <Field label="Application" required>
              <Select value={form.applicationId} onChange={(e) => setForm({ ...form, applicationId: e.target.value })} required>
                {applications.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.project?.key ? `${a.project.key} › ` : ''}
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Process name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Business purpose">
            <Textarea rows={2} value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          </Field>
          <Field label="Process overview">
            <Textarea rows={3} value={form.overview} onChange={(e) => setForm({ ...form, overview: e.target.value })} />
          </Field>
          <ErrorNote>{s.error}</ErrorNote>
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="create-process" loading={s.loading}>
            Create process
          </Button>
        </div>
      </Modal>
    </>
  );
}
