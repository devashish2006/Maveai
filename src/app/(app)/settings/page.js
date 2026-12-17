import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { can, permissionsFor, ROLE_LABELS } from '@/lib/permissions';
import { getAISettings } from '@/lib/settings';
import { llmStatus } from '@/lib/ai/llm';
import { embeddingConfig } from '@/lib/ai/embeddings';
import { storageStatus } from '@/lib/storage';
import { PageHeader } from '@/components/shell/page-header';
import { Card, CardHeader, CardBody, Badge } from '@/components/ui';
import { AISettingsPanel, PlatformStatus, UsersPanel, DemoDataPanel } from '@/components/settings/settings-panels';

export const metadata = { title: 'Settings' };

function dbHost() {
  try {
    const u = new URL(process.env.DATABASE_URL);
    return `${u.hostname}:${u.port || 5432}`;
  } catch {
    return 'not configured';
  }
}

export default async function SettingsPage() {
  const user = await requireUser();
  const perms = permissionsFor(user);
  if (!can(user, 'settings.manage')) {
    return (
      <>
        <PageHeader title="Settings" description="Your account and permissions." />
        <Card>
          <CardHeader title="Your access" />
          <CardBody className="space-y-3 text-[13px]">
            <div>
              Signed in as <b>{user.name}</b> ({user.email}) — role <Badge tone="blue">{ROLE_LABELS[user.role]}</Badge>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(perms)
                .filter(([, v]) => v)
                .map(([k]) => (
                  <Badge key={k}>{k}</Badge>
                ))}
            </div>
            <p className="text-navy-500">Platform, AI and user settings are managed by admins.</p>
          </CardBody>
        </Card>
      </>
    );
  }
  const [settings, users, projects, demoCount] = await Promise.all([
    getAISettings(),
    prisma.user.findMany({
      select: { id: true, email: true, name: true, role: true, active: true, lastLoginAt: true, memberships: { select: { projectId: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.project.findMany({ select: { id: true, key: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.technicalObject.count({ where: { status: 'DEMO' } }),
  ]);
  return (
    <>
      <PageHeader title="Settings" description="AI provider, embeddings, storage, authentication and user management." />
      <div className="space-y-6">
        <DemoDataPanel hasDemo={demoCount > 0} />
        <AISettingsPanel settings={settings} llm={llmStatus(settings.model || undefined)} embeddings={embeddingConfig()} />
        <PlatformStatus storage={storageStatus()} auth={{ provider: (process.env.AUTH_PROVIDER || 'local').toLowerCase() }} database={{ host: dbHost() }} />
        <UsersPanel users={users} projects={projects} currentUserId={user.id} authProvider={(process.env.AUTH_PROVIDER || 'local').toLowerCase()} />
        <Card>
          <CardHeader title="Data import" />
          <CardBody className="text-[13px] text-navy-600">
            Bulk-import approved technical metadata and relationships on the{' '}
            <Link href="/technical/import" className="text-accent hover:underline">
              Import page
            </Link>
            . A clearly-labelled demo dataset is available in <code>samples/demo-technical-import.json</code>.
          </CardBody>
        </Card>
      </div>
    </>
  );
}
