'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import clsx from 'clsx';
import {
  Sparkles, Send, Plus, Trash2, MessageSquare, FileText, FileCode2, Cpu, Workflow, BookOpen, Loader2, ChevronDown, ChevronRight, AlertTriangle, FolderKanban, AppWindow, Box,
} from 'lucide-react';
import { Button, Select, Badge, InfoNote } from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { ObjectPicker } from '@/components/technical/relationship-dialog';
import { apiFetch } from '@/lib/client-api';
import { timeAgo } from '@/lib/format';

const SOURCE_ICON = { DOCUMENT: FileText, CODE_FILE: FileCode2, TECHNICAL_OBJECT: Cpu, BUSINESS_PROCESS: Workflow, SPECIFICATION: BookOpen };
const LEVEL_ICON = { PROJECT: FolderKanban, APPLICATION: AppWindow, OBJECT: Box };

const EXAMPLES = {
  PROJECT: ['Explain the complete Inbound process.', 'Explain the Outbound business flow.', 'Which tables are used across MDEW?', 'What is the complete frontend-to-backend flow?'],
  APPLICATION: ['Explain this application’s business process step by step.', 'What is the complete frontend-to-backend flow?', 'Which tables are used in this process?', 'Summarize the functional specification.'],
  OBJECT: ['Explain this object and its purpose.', 'Which function module is called by this API?', 'Which tables does it read or update?', 'Suggest test cases for this object.'],
};

function Answer({ content, citations }) {
  const byMarker = useMemo(() => Object.fromEntries(citations.map((c) => [c.marker, c])), [citations]);
  const md = useMemo(() => content.replace(/\[(S\d+)\]/g, '[$1](#cite-$1)'), [content]);
  return (
    <div className="rich-text text-[13.5px] leading-relaxed text-navy-800">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            if (href?.startsWith('#cite-')) {
              const c = byMarker[href.slice(6)];
              if (!c) return <span className="text-navy-400">{children}</span>;
              return (
                <Link
                  href={c.href}
                  title={c.label}
                  className="mx-0.5 inline-flex items-center rounded bg-accent-soft px-1 align-baseline text-[11px] font-semibold text-accent no-underline hover:bg-accent hover:text-white"
                >
                  {c.marker}
                </Link>
              );
            }
            const safe = href && (href.startsWith('/') || href.startsWith('https://') || href.startsWith('#'));
            return safe ? (
              <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            );
          },
        }}
      >
        {md}
      </ReactMarkdown>
    </div>
  );
}

function SourceRow({ c }) {
  const Icon = SOURCE_ICON[c.sourceType] || FileText;
  return (
    <li>
      <Link href={c.href} className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-canvas">
        <span className={clsx('mt-0.5 rounded px-1 text-[10px] font-semibold', c.cited ? 'bg-accent text-white' : 'bg-slate-100 text-slate-600')}>{c.marker}</span>
        <Icon className="mt-0.5 size-3.5 shrink-0 text-navy-400" />
        <span className="min-w-0">
          <span className="block truncate text-[12px] font-medium text-navy-900">{c.label}</span>
          {c.snippet && <span className="line-clamp-2 block text-[11px] text-navy-500">{c.snippet}</span>}
        </span>
      </Link>
    </li>
  );
}

function Sources({ citations }) {
  const [showAll, setShowAll] = useState(false);
  const cited = citations.filter((c) => c.cited);
  const other = citations.filter((c) => !c.cited);
  if (!citations.length) return null;
  return (
    <div className="mt-3 rounded-lg border border-line bg-canvas/40 p-2">
      <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Sources cited ({cited.length})</div>
      {cited.length ? (
        <ul>{cited.map((c) => <SourceRow key={c.id || c.marker} c={c} />)}</ul>
      ) : (
        <p className="px-2 pb-1 text-[12px] text-navy-500">The answer did not cite any company source.</p>
      )}
      {other.length > 0 && (
        <>
          <button onClick={() => setShowAll((v) => !v)} className="mt-1 flex items-center gap-1 px-2 text-[11px] font-medium text-navy-500 hover:text-navy-800">
            {showAll ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />} Also retrieved ({other.length})
          </button>
          {showAll && <ul className="mt-1">{other.map((c) => <SourceRow key={c.id || c.marker} c={c} />)}</ul>}
        </>
      )}
    </div>
  );
}

export function ChatPanel({ projects, applications, fixedScope, initial = {}, aiConfigured, allowSourceCode, canAsk = true, showHistory = true, height = 'calc(100vh - 220px)' }) {
  const { toast } = useToast();
  const [conversationId, setConversationId] = useState(initial.conversationId || null);
  const [conversationMeta, setConversationMeta] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [history, setHistory] = useState([]);
  const [level, setLevel] = useState(fixedScope?.level || initial.level || 'PROJECT');
  const [projectId, setProjectId] = useState(fixedScope?.projectId || initial.projectId || projects[0]?.id || '');
  const [applicationId, setApplicationId] = useState(fixedScope?.applicationId || initial.applicationId || applications[0]?.id || '');
  const [object, setObject] = useState(initial.object || null);
  const bottomRef = useRef(null);
  const autoSent = useRef(false);

  const loadHistory = useCallback(async () => {
    if (!showHistory) return;
    try {
      const qs = fixedScope?.applicationId ? `?applicationId=${fixedScope.applicationId}` : '';
      const { conversations } = await apiFetch(`/api/ai/conversations${qs}`);
      setHistory(conversations);
    } catch {
      /* non-fatal */
    }
  }, [showHistory, fixedScope?.applicationId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const openConversation = useCallback(
    async (id) => {
      setLoadingConv(true);
      try {
        const { conversation } = await apiFetch(`/api/ai/conversations/${id}`);
        setConversationId(conversation.id);
        setConversationMeta(conversation);
        setMessages(conversation.messages);
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        setLoadingConv(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (initial.conversationId) openConversation(initial.conversationId);
  }, [initial.conversationId, openConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  function newChat() {
    setConversationId(null);
    setConversationMeta(null);
    setMessages([]);
    setInput('');
  }

  const send = useCallback(
    async (text) => {
      const question = (text ?? input).trim();
      if (!question || sending) return;
      let scope;
      if (!conversationId) {
        if (level === 'OBJECT' && !object) return toast('Choose an object for Object AI', 'error');
        scope = { level, projectId: level === 'PROJECT' ? projectId : null, applicationId: level === 'APPLICATION' ? applicationId : null, objectId: level === 'OBJECT' ? object?.id : null };
      }
      setInput('');
      setSending(true);
      const tempId = `tmp-${Date.now()}`;
      setMessages((m) => [...m, { id: tempId, role: 'user', content: question, citations: [] }]);
      try {
        const { conversation, message } = await apiFetch('/api/ai/chat', { method: 'POST', body: { conversationId, question, scope } });
        if (!conversationId) {
          setConversationId(conversation.id);
          setConversationMeta({ ...conversation, objectName: object?.name, application: applications.find((a) => a.id === conversation.applicationId), project: projects.find((p) => p.id === conversation.projectId) });
        }
        setMessages((m) => [...m, message]);
        loadHistory();
      } catch (e) {
        setMessages((m) => [...m, { id: `err-${Date.now()}`, role: 'assistant', content: `**Request failed.** ${e.message}`, citations: [], error: 'request' }]);
      } finally {
        setSending(false);
      }
    },
    [input, sending, conversationId, level, projectId, applicationId, object, toast, loadHistory, applications, projects]
  );

  useEffect(() => {
    if (initial.question && !autoSent.current && canAsk && !initial.conversationId) {
      autoSent.current = true;
      send(initial.question);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function removeConversation(id) {
    if (!confirm('Delete this conversation?')) return;
    try {
      await apiFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
      if (id === conversationId) newChat();
      loadHistory();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  const activeLevel = conversationMeta?.contextLevel || level;
  const LevelIcon = LEVEL_ICON[activeLevel];
  const scopeLabel = conversationMeta
    ? conversationMeta.contextLevel === 'OBJECT'
      ? `Object AI · ${conversationMeta.objectName || 'object'}`
      : conversationMeta.contextLevel === 'APPLICATION'
        ? `Application AI · ${conversationMeta.application?.name || ''}`
        : `Project AI · ${conversationMeta.project?.name || ''}`
    : null;

  return (
    <div className="flex overflow-hidden rounded-xl border border-line bg-white shadow-card" style={{ height }}>
      {showHistory && (
        <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-canvas/40 md:flex">
          <div className="p-3">
            <Button variant="secondary" icon={Plus} className="w-full" onClick={newChat}>
              New conversation
            </Button>
          </div>
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-navy-400">History</div>
          <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            {history.length === 0 && <li className="px-2 py-2 text-xs text-navy-400">No conversations yet.</li>}
            {history.map((c) => (
              <li key={c.id} className="group relative">
                <button
                  onClick={() => openConversation(c.id)}
                  className={clsx('w-full rounded-md px-2 py-1.5 pr-7 text-left hover:bg-white', c.id === conversationId && 'bg-white shadow-card')}
                >
                  <span className="flex items-center gap-1.5 text-[12px] font-medium text-navy-900">
                    <MessageSquare className="size-3 shrink-0 text-navy-400" />
                    <span className="truncate">{c.title}</span>
                  </span>
                  <span className="block pl-[18px] text-[10px] text-navy-400">
                    {c.contextLevel.toLowerCase()}
                    {c.application ? ` · ${c.application.name}` : ''} · {timeAgo(c.updatedAt)}
                  </span>
                </button>
                <button onClick={() => removeConversation(c.id)} className="absolute right-1.5 top-2 hidden rounded p-0.5 text-navy-400 hover:text-red-600 group-hover:block" aria-label="Delete conversation">
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          {scopeLabel ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-accent-soft px-2 py-1 text-xs font-medium text-accent">
              <LevelIcon className="size-3.5" /> {scopeLabel}
            </span>
          ) : fixedScope ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-accent-soft px-2 py-1 text-xs font-medium text-accent">
              <LevelIcon className="size-3.5" /> {fixedScope.label}
            </span>
          ) : (
            <>
              <span className="text-xs font-medium text-navy-500">Context:</span>
              <Select value={level} onChange={(e) => setLevel(e.target.value)} className="h-8 w-40 text-xs">
                <option value="PROJECT">Project AI</option>
                <option value="APPLICATION">Application AI</option>
                <option value="OBJECT">Object AI</option>
              </Select>
              {level === 'PROJECT' && (
                <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-8 w-48 text-xs">
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
              {level === 'APPLICATION' && (
                <Select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} className="h-8 w-56 text-xs">
                  {applications.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.project?.key} › {a.name}
                    </option>
                  ))}
                </Select>
              )}
              {level === 'OBJECT' && (
                <span className="text-xs font-medium text-navy-900">{object ? <span className="font-mono">{object.name}</span> : <span className="text-navy-400">choose an object below</span>}</span>
              )}
            </>
          )}
          {(conversationId || fixedScope) && (
            <Button size="xs" variant="ghost" icon={Plus} className="ml-auto" onClick={newChat}>
              New chat
            </Button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 md:px-8">
          {!aiConfigured && (
            <InfoNote tone="amber" icon={AlertTriangle} className="mb-4">
              The AI provider (Groq) is not configured on the server yet. Questions still run retrieval and list matching sources, but no answer can be generated. An admin can configure it in Settings → AI.
            </InfoNote>
          )}
          {loadingConv && <div className="flex items-center gap-2 text-sm text-navy-500"><Loader2 className="size-4 animate-spin" /> Loading conversation…</div>}
          {messages.length === 0 && !loadingConv && (
            <div className="mx-auto max-w-2xl pt-6 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-orange shadow-brand">
                <Sparkles className="size-5" />
              </div>
              <h2 className="mt-3 text-base font-semibold text-navy-900">Ask about MDEW knowledge</h2>
              <p className="mt-1 text-[13px] text-navy-500">
                Answers are grounded in indexed documents, code, processes, APIs, function modules and tables, with clickable citations. General SAP knowledge is labelled separately.
                {!allowSourceCode && ' Source code content is not sent to the AI provider (admin setting).'}
              </p>
              {!fixedScope && level === 'OBJECT' && !object && (
                <div className="mx-auto mt-4 max-w-md text-left">
                  <ObjectPicker value={object} onChange={setObject} />
                </div>
              )}
              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                {EXAMPLES[activeLevel].map((q) => (
                  <button
                    key={q}
                    disabled={!canAsk || (level === 'OBJECT' && !object && !fixedScope)}
                    onClick={() => send(q)}
                    className="rounded-lg border border-line bg-white px-3 py-2.5 text-left text-[13px] text-navy-700 shadow-card hover:border-accent hover:text-navy-900 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-brand to-brand-light px-4 shadow-brand py-2.5 text-[13.5px] text-white">{m.content}</div>
                </div>
              ) : (
                <div key={m.id} className="flex gap-3">
                  <div className={clsx('flex size-7 shrink-0 items-center justify-center rounded-lg', m.error ? 'bg-amber-100 text-amber-700' : 'bg-accent-soft text-accent')}>
                    {m.error ? <AlertTriangle className="size-4" /> : <Sparkles className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Answer content={m.content} citations={m.citations || []} />
                    <Sources citations={m.citations || []} />
                    {(m.groundingNote || m.model) && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-navy-400">
                        {m.groundingNote && <span>{m.groundingNote}</span>}
                        {m.model && <Badge tone="gray">{m.provider} · {m.model}</Badge>}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
            {sending && (
              <div className="flex items-center gap-3 text-[13px] text-navy-500">
                <div className="flex size-7 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Loader2 className="size-4 animate-spin" />
                </div>
                Retrieving knowledge and generating a grounded answer…
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="border-t border-line p-3"
        >
          {canAsk ? (
            <div className="mx-auto flex max-w-3xl items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                maxLength={4000}
                placeholder="Ask a question… (Enter to send, Shift+Enter for a new line)"
                className="max-h-40 min-h-[40px] flex-1 resize-y rounded-lg border border-line-strong px-3 py-2.5 text-[13.5px] shadow-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              <Button type="submit" variant="primary" icon={Send} loading={sending} disabled={!input.trim()} className="h-10">
                Ask
              </Button>
            </div>
          ) : (
            <p className="text-center text-[13px] text-navy-500">Your role (Viewer) has read-only access and cannot ask the AI assistant.</p>
          )}
        </form>
      </section>
    </div>
  );
}
