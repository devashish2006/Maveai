import { requireUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { can } from '@/lib/permissions';
import { getProjectsForSelect, getApplicationsForSelect } from '@/lib/data';
import { accessibleProjectIds } from '@/lib/access';
import { getAISettings } from '@/lib/settings';
import { llmStatus } from '@/lib/ai/llm';
import { PageHeader } from '@/components/shell/page-header';
import { ChatPanel } from '@/components/assistant/chat-panel';

export const metadata = { title: 'AI Assistant' };

export default async function AssistantPage({ searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [projects, applications, settings] = await Promise.all([getProjectsForSelect(user), getApplicationsForSelect(user), getAISettings()]);
  const str = (v) => (typeof v === 'string' ? v : undefined);
  let object = null;
  if (str(sp.object)) {
    object = await prisma.technicalObject.findFirst({
      where: { id: sp.object, projectId: { in: await accessibleProjectIds(user) } },
      select: { id: true, name: true, type: true },
    });
  }
  const appId = str(sp.app) && applications.some((a) => a.id === sp.app) ? sp.app : undefined;
  const initial = {
    question: str(sp.q),
    conversationId: str(sp.c),
    level: object ? 'OBJECT' : appId ? 'APPLICATION' : 'PROJECT',
    projectId: str(sp.project) && projects.some((p) => p.id === sp.project) ? sp.project : projects[0]?.id,
    applicationId: appId,
    object,
  };
  return (
    <>
      <PageHeader
        title="AI Assistant"
        description="Ask about business processes, specifications, APIs, function modules, tables, UI5 and ABAP code. Choose Project, Application or Object context — the assistant retrieves that context automatically."
      />
      <ChatPanel
        projects={projects}
        applications={applications}
        initial={initial}
        aiConfigured={llmStatus(settings.model || undefined).configured}
        allowSourceCode={settings.allowSourceCode}
        canAsk={can(user, 'ai.ask')}
      />
    </>
  );
}
