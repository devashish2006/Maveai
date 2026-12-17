'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Info, BookOpen, FileText, Settings } from 'lucide-react';

const ICONS = { info: Info, book: BookOpen, file: FileText, settings: Settings };
import { Button, Card, CardHeader, CardBody, Field, Input, Textarea, Select, ErrorNote, TextBlock } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/client-api';
import { useSubmit } from '@/lib/hooks';
import { VERIFICATION } from '@/lib/constants';

// Displays a set of text fields in a card; authorised users can switch to edit mode.
// fields: [{ key, label, type: 'text' | 'textarea' | 'status', rows }]
export function EditableFields({ title, icon, description, fields, values, endpoint, method = 'PATCH', canEdit, columns = 1, statusOptions }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ''])));
  const s = useSubmit();

  function startEdit() {
    setForm(Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ''])));
    setEditing(true);
  }

  function save(e) {
    e.preventDefault();
    s.run(async () => {
      await apiFetch(endpoint, { method, body: form });
      toast('Saved');
      setEditing(false);
      router.refresh();
    });
  }

  const statuses = statusOptions || Object.keys(VERIFICATION);

  return (
    <Card>
      <CardHeader
        title={title}
        icon={ICONS[icon]}
        description={description}
        actions={
          canEdit && !editing && (
            <Button size="sm" variant="ghost" icon={Pencil} onClick={startEdit}>
              Edit
            </Button>
          )
        }
      />
      <CardBody>
        {editing ? (
          <form onSubmit={save} className="space-y-4">
            <div className={columns === 2 ? 'grid gap-4 md:grid-cols-2' : 'space-y-4'}>
              {fields.map((f) => (
                <Field key={f.key} label={f.label} required={f.required} className={f.full ? 'md:col-span-2' : ''}>
                  {f.type === 'status' ? (
                    <Select value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                      {statuses.map((k) => (
                        <option key={k} value={k}>
                          {VERIFICATION[k].label}
                        </option>
                      ))}
                    </Select>
                  ) : f.type === 'text' ? (
                    <Input value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} required={f.required} />
                  ) : (
                    <Textarea rows={f.rows || 3} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                  )}
                </Field>
              ))}
            </div>
            <ErrorNote>{s.error}</ErrorNote>
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={s.loading}>
                Save changes
              </Button>
            </div>
          </form>
        ) : (
          <div className={columns === 2 ? 'grid gap-x-8 gap-y-4 md:grid-cols-2' : 'space-y-4'}>
            {fields
              .filter((f) => f.type !== 'status' && !f.hideInView)
              .map((f) => (
                <div key={f.key} className={f.full ? 'md:col-span-2' : ''}>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">{f.label}</div>
                  <TextBlock text={values[f.key]} />
                </div>
              ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
