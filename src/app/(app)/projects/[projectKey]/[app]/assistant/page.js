import { requireUser } from '@/lib/auth/session';
import { can } from '@/lib/permissions';
import { getApplication } from '@/lib/data';
import { getAISettings } from '@/lib/settings';
import { llmStatus } from '@/lib/ai/llm';
import { ChatPanel } from '@/components/assistant/chat-panel';

export default async function AppAssistantPage({ params, searchParams }) {
  const user = await requireUser();
  const { projectKey, app: slug } = await params;
  const { q } = await searchParams;
  const { project, app } = await getApplication(user, projectKey, slug);
  const settings = await getAISettings();
  return (
    <ChatPanel
      projects={[{ id: project.id, name: project.name, key: project.key }]}
      applications={[{ ...app, project: { key: project.key } }]}
      fixedScope={{ level: 'APPLICATION', projectId: project.id, applicationId: app.id, label: `Application AI · ${app.name} (includes ${project.key} project knowledge)` }}
      initial={{ question: typeof q === 'string' ? q : undefined }}
      aiConfigured={llmStatus(settings.model || undefined).configured}
      allowSourceCode={settings.allowSourceCode}
      canAsk={can(user, 'ai.ask')}
      height="calc(100vh - 300px)"
    />
  );
}
