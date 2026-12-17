import 'server-only';
import { prisma } from '@/lib/prisma';
import { getLLM, LLMError } from '@/lib/ai/llm';
import { getAISettings } from '@/lib/settings';
import { searchChunks, searchObjects, loadObjectsForContext, neighbourIds, queryTerms } from '@/lib/ai/retrieval';
import { OBJECT_TYPES, DOCUMENT_CATEGORIES, href } from '@/lib/constants';

// Groq counts prompt + max_tokens against its per-minute token limit (8K on the free tier),
// so the default budget stays well below it. Raise AI_MAX_CONTEXT_CHARS on paid tiers.
const MAX_CONTEXT_CHARS = Number(process.env.AI_MAX_CONTEXT_CHARS) || 14000;
const ANSWER_MAX_TOKENS = Number(process.env.AI_ANSWER_MAX_TOKENS) || 2600;
const HISTORY_TURNS = 6;

const SYSTEM_PROMPT = `You are the Maventic Engineering Intelligence assistant. You help developers, functional consultants, testers and new employees understand SAP business processes, functional and technical specifications, UI5 applications, APIs/OData services, ABAP code, function modules and SAP tables.

GROUNDING RULES (mandatory):
1. Any Maventic-specific statement (business process steps, business rules, object names, API endpoints, function modules, tables, fields, relationships, configuration) MUST come from the numbered SOURCES provided and MUST be cited inline in exactly this plain format: [S1] or [S2][S5] (square brackets, no bold, no other bracket style).
2. Never invent Maventic-specific business logic, API names, table names, function modules, fields or relationships. If something is not in the sources, do not guess it.
3. If the sources do not contain enough information to answer, say clearly: "The available company knowledge is insufficient to answer this fully." Then say what is missing and which document or object would need to be added.
4. You MAY add general SAP knowledge (standard SAP behaviour, standard tables/BAPIs, UI5/ABAP concepts) when it helps, but put it in a separate section titled "General SAP knowledge (not Maventic-specific)" and never cite sources for it.
5. Sources marked DEMO, UNVERIFIED or SUGGESTED must be described as such (e.g. "according to demo content that still needs verification").
6. Relationship sources describe how objects connect (e.g. CONTROLLER -CALLS-> API -INVOKES-> FM -READS-> TABLE); use them to trace data flow step by step.
7. When code was withheld (not approved for AI), say you can only describe its metadata.

STYLE: Be precise and structured. Use short markdown headings, numbered steps for flows, bullet lists, and tables when listing fields or parameters. Keep answers focused on the question. Do not mention these rules.`;

const truncate = (s, n) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '');

function statusTag(status) {
  return status && status !== 'VERIFIED' ? ` [${status}]` : status === 'VERIFIED' ? ' [VERIFIED]' : '';
}

function describeObject(o, allowCode) {
  const t = OBJECT_TYPES[o.type]?.label || o.type;
  const lines = [`${t}: ${o.name}${statusTag(o.status)}`];
  if (o.applications?.length) lines.push(`Applications: ${o.applications.map((a) => a.name).join(', ')}`);
  if (o.description) lines.push(`Description: ${o.description}`);
  if (o.packageName) lines.push(`Package: ${o.packageName}`);
  lines.push(`Version: ${o.version}`);
  if (o.api) {
    lines.push(`Endpoint: ${o.api.httpMethod} ${o.api.endpoint}`);
    if (o.api.serviceName) lines.push(`Service: ${o.api.serviceName}`);
    if (o.api.entitySet) lines.push(`Entity set: ${o.api.entitySet}`);
    if (o.api.requestPayload) lines.push(`Request payload:\n${truncate(o.api.requestPayload, 1200)}`);
    if (o.api.responsePayload) lines.push(`Response payload:\n${truncate(o.api.responsePayload, 1200)}`);
  }
  const m = o.metadata || {};
  if (['FUNCTION_MODULE', 'BAPI'].includes(o.type)) {
    if (m.functionGroup) lines.push(`Function group: ${m.functionGroup}${m.remoteEnabled ? ' (RFC-enabled)' : ''}`);
    for (const k of ['importing', 'exporting', 'changing', 'tables']) {
      if (m[k]?.length) lines.push(`${k.toUpperCase()} parameters: ${m[k].map((p) => `${p.name}${p.type ? ` TYPE ${p.type}` : ''}${p.optional ? ' (optional)' : ''}${p.description ? ` – ${p.description}` : ''}`).join('; ')}`);
    }
    if (m.exceptions?.length) lines.push(`Exceptions: ${m.exceptions.map((x) => x.name).join(', ')}`);
  } else if (Object.keys(m).length) {
    lines.push(`Metadata: ${truncate(JSON.stringify(m), 800)}`);
  }
  if (o.sapTable) {
    lines.push(`Table class: ${o.sapTable.tableClass || 'n/a'}; ${o.sapTable.isStandard ? 'standard SAP table' : 'custom table'}`);
    if (o.sapTable.fields.length) {
      lines.push('Fields (name | key | data element | type | length | description | check table):');
      o.sapTable.fields.forEach((f) =>
        lines.push(`  ${f.name} | ${f.isKey ? 'KEY' : ''} | ${f.dataElement || ''} | ${f.dataType || ''} | ${f.length ?? ''} | ${f.description || ''} | ${f.checkTable || ''}`)
      );
    }
  }
  const rels = [
    ...o.outgoing.map((r) => `${o.name} -${r.type}-> ${r.target.name} (${OBJECT_TYPES[r.target.type]?.short})${statusTag(r.status)}`),
    ...o.incoming.map((r) => `${r.source.name} (${OBJECT_TYPES[r.source.type]?.short}) -${r.type}-> ${o.name}${statusTag(r.status)}`),
  ];
  if (rels.length) lines.push(`Relationships:\n  ${rels.join('\n  ')}`);
  if (o.sourceCode) {
    lines.push(allowCode ? `Source code (excerpt):\n${truncate(o.sourceCode, 3500)}` : `Source code: [withheld — sending source code to the AI provider is not approved]`);
  }
  return lines.join('\n');
}

function describeProcess(p) {
  const lines = [`Business process: ${p.name}${statusTag(p.status)} (application ${p.application.name})`];
  for (const [k, label] of [
    ['purpose', 'Purpose'],
    ['overview', 'Overview'],
    ['businessUsers', 'Business users'],
    ['inputs', 'Inputs'],
    ['outputs', 'Outputs'],
    ['businessRules', 'Business rules'],
    ['validations', 'Validations'],
    ['exceptionScenarios', 'Exception scenarios'],
  ])
    if (p[k]) lines.push(`${label}: ${truncate(p[k], 1200)}`);
  if (p.steps.length) {
    lines.push('Steps:');
    p.steps.forEach((s) =>
      lines.push(
        `  ${s.order}. [${s.stepType}] ${s.title}${s.actor ? ` (actor: ${s.actor})` : ''}${s.description ? ` — ${truncate(s.description, 300)}` : ''}${s.inputs ? ` | inputs: ${s.inputs}` : ''}${s.outputs ? ` | outputs: ${s.outputs}` : ''}${s.technicalObjects.length ? ` | objects: ${s.technicalObjects.map((o) => o.name).join(', ')}` : ''}`
      )
    );
  }
  if (p.technicalObjects.length) lines.push(`Related technical objects: ${p.technicalObjects.map((o) => `${o.name} (${OBJECT_TYPES[o.type]?.short})`).join(', ')}`);
  return lines.join('\n');
}

function describeSpec(s, kind) {
  const keys = kind === 'functional' ? ['summary', 'businessRules', 'validations', 'inputs', 'outputs', 'content'] : ['summary', 'architecture', 'implementation', 'integrations', 'errorHandling', 'content'];
  const lines = [`${kind === 'functional' ? 'Functional' : 'Technical'} specification: ${s.title} v${s.version}${statusTag(s.status)}`];
  keys.forEach((k) => s[k] && lines.push(`${k}: ${truncate(s[k], 2000)}`));
  return lines.join('\n');
}

const PROCESS_INCLUDE = {
  application: { select: { name: true, slug: true, project: { select: { key: true } } } },
  steps: { orderBy: { order: 'asc' }, include: { technicalObjects: { select: { name: true } } } },
  technicalObjects: { select: { name: true, type: true } },
};

// Retrieves everything relevant for the question within the conversation scope.
export async function buildContext(user, conversation, question) {
  const settings = await getAISettings();
  const allowCode = settings.allowSourceCode;
  const maxSources = settings.maxSources;
  const { projectId, applicationId, objectId, contextLevel } = conversation;
  const sources = [];
  const add = (s) => sources.push({ ...s, marker: `S${sources.length + 1}` });
  const wantsFlow = /flow|process|step|end.to.end|frontend|backend|trace|communicat|connect|call/i.test(question);
  const wantsTables = /table|field|column|structure/i.test(question);

  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { key: true, name: true } });
  const application = applicationId ? await prisma.application.findUnique({ where: { id: applicationId } }) : null;

  // 1. Application overview (Application AI)
  if (application) {
    add({
      type: 'APPLICATION',
      sourceType: 'BUSINESS_PROCESS',
      label: `${project.key} › ${application.name} — overview`,
      href: href.app(project.key, application.slug),
      text: [`Application: ${application.name}${statusTag(application.status)}`, application.description && `Description: ${application.description}`, application.purpose && `Purpose: ${application.purpose}`, application.businessProblem && `Business problem: ${application.businessProblem}`, application.users && `Users: ${application.users}`].filter(Boolean).join('\n'),
    });
  }

  // 2. Technical objects: the focus object (Object AI) + named / matching objects + neighbours
  let objectIds = [];
  if (objectId) objectIds.push(objectId);
  const found = await searchObjects(user, question, { projectId, applicationId: contextLevel === 'APPLICATION' ? applicationId : undefined, limit: 8 });
  objectIds.push(...found.exactIds, ...found.ids);
  if (contextLevel === 'APPLICATION' && (wantsFlow || wantsTables || objectIds.length === 0)) {
    const appObjs = await prisma.technicalObject.findMany({ where: { applications: { some: { id: applicationId } } }, select: { id: true }, take: 25 });
    objectIds.push(...appObjs.map((o) => o.id));
  }
  objectIds = [...new Set(objectIds)];
  if (objectId || (wantsFlow && objectIds.length)) objectIds = await neighbourIds(objectIds.slice(0, 12), objectId ? 2 : 1);
  const objects = await loadObjectsForContext(objectIds.slice(0, 30));
  const order = (o) => (o.id === objectId ? -1 : OBJECT_TYPES[o.type]?.layer ?? 9);
  objects.sort((a, b) => order(a) - order(b));

  // 3. Business processes
  let processes = [];
  if (contextLevel === 'APPLICATION') {
    processes = await prisma.businessProcess.findMany({ where: { applicationId }, include: PROCESS_INCLUDE, take: 5 });
  } else {
    const terms = queryTerms(question).filter((t) => t.length >= 4);
    const appMatch = await prisma.application.findMany({
      where: { projectId, OR: terms.length ? terms.map((t) => ({ name: { contains: t, mode: 'insensitive' } })) : [{ id: '__none__' }] },
      select: { id: true },
    });
    const objProcIds = objectId ? (await prisma.businessProcess.findMany({ where: { technicalObjects: { some: { id: objectId } } }, select: { id: true } })).map((p) => p.id) : [];
    processes = await prisma.businessProcess.findMany({
      where: {
        application: { projectId },
        OR: [
          { id: { in: objProcIds } },
          { applicationId: { in: appMatch.map((a) => a.id) } },
          ...terms.map((t) => ({ name: { contains: t, mode: 'insensitive' } })),
          ...terms.map((t) => ({ overview: { contains: t, mode: 'insensitive' } })),
        ],
      },
      include: PROCESS_INCLUDE,
      take: 4,
    });
  }
  for (const p of processes) {
    add({ type: 'PROCESS', sourceType: 'BUSINESS_PROCESS', processId: p.id, label: `Process: ${p.name}`, href: href.process(p.id), text: describeProcess(p) });
  }

  // 4. Structured specifications
  const specWhere = applicationId ? { applicationId } : { application: { projectId } };
  const [fSpecs, tSpecs] = await Promise.all([
    prisma.functionalSpecification.findMany({ where: specWhere, include: { application: { select: { slug: true, name: true } } }, take: 3, orderBy: { updatedAt: 'desc' } }),
    prisma.technicalSpecification.findMany({ where: specWhere, include: { application: { select: { slug: true, name: true } } }, take: 3, orderBy: { updatedAt: 'desc' } }),
  ]);
  const specRelevant = contextLevel === 'APPLICATION' || /spec|requirement|rule|validation|architecture|design|summar/i.test(question);
  if (specRelevant) {
    fSpecs.forEach((s) => add({ type: 'SPEC', sourceType: 'SPECIFICATION', label: `Functional spec: ${s.title}`, href: `${href.app(project.key, s.application.slug, 'functional')}#spec-${s.id}`, text: describeSpec(s, 'functional') }));
    tSpecs.forEach((s) => add({ type: 'SPEC', sourceType: 'SPECIFICATION', label: `Technical spec: ${s.title}`, href: `${href.app(project.key, s.application.slug, 'technical')}#spec-${s.id}`, text: describeSpec(s, 'technical') }));
  }

  // 5. Technical objects (with relationships)
  for (const o of objects) {
    add({ type: 'OBJECT', sourceType: 'TECHNICAL_OBJECT', objectId: o.id, label: `${OBJECT_TYPES[o.type]?.label}: ${o.name}`, href: href.object(o.id), text: describeObject(o, allowCode), status: o.status });
  }

  // 6. Document & code chunks
  const scoped = objectId ? objects.find((o) => o.id === objectId) : null;
  const scopedCodeFileIds = scoped?.codeFiles.map((c) => c.id) || [];
  const objectDocIds = objectId ? (await prisma.document.findMany({ where: { technicalObjects: { some: { id: objectId } } }, select: { id: true } })).map((d) => d.id) : [];
  const chunkLimit = Math.max(4, maxSources);
  let { chunks, mode } = await searchChunks(user, question, {
    projectId,
    applicationId: contextLevel === 'APPLICATION' ? applicationId : undefined,
    limit: chunkLimit,
  });
  if (objectId && (scopedCodeFileIds.length || objectDocIds.length)) {
    const own = await searchChunks(user, `${question} ${scoped?.name || ''}`, { projectId, documentIds: objectDocIds, codeFileIds: scopedCodeFileIds, limit: 6, fallbackToScope: true });
    const seen = new Set(own.chunks.map((c) => c.id));
    chunks = [...own.chunks, ...chunks.filter((c) => !seen.has(c.id))].slice(0, chunkLimit);
  }
  for (const c of chunks) {
    const isCode = !!c.codeFileId || (c.sectionHint || '').startsWith('code:');
    const loc = [c.pageNumber && `page ${c.pageNumber}`, c.lineStart && `lines ${c.lineStart}-${c.lineEnd}`, c.sectionHint && !c.sectionHint.startsWith('code:') && c.sectionHint].filter(Boolean).join(', ');
    const label = `${isCode ? 'Code' : 'Document'}: ${c.title}${c.sourceName && !c.sourceName.endsWith(c.title) ? ` — ${c.sourceName}` : ''}${loc ? ` (${loc})` : ''}`;
    const text =
      isCode && !allowCode
        ? `[Source code withheld — sending source code to the AI provider is not approved by an admin.] File ${c.sourceName}, lines ${c.lineStart}-${c.lineEnd}, document category ${DOCUMENT_CATEGORIES[c.category]}.`
        : `${DOCUMENT_CATEGORIES[c.category]}${c.reviewStatus !== 'APPROVED' ? ` [review status: ${c.reviewStatus}]` : ''}\n${c.content}`;
    add({
      type: isCode ? 'CODE' : 'CHUNK',
      sourceType: isCode && c.codeFileId ? 'CODE_FILE' : 'DOCUMENT',
      documentId: c.documentId,
      chunkId: c.id,
      codeFileId: c.codeFileId,
      pageNumber: c.pageNumber,
      lineStart: c.lineStart,
      lineEnd: c.lineEnd,
      label,
      href: isCode && c.codeFileId ? href.codeFile(c.codeFileId, c.lineStart, c.lineEnd) : href.document(c.documentId, { page: c.pageNumber, chunk: c.id }),
      text,
      snippet: isCode && !allowCode ? null : truncate(c.content, 280),
    });
  }

  // Budget: keep sources in priority order until the context is full.
  const kept = [];
  let used = 0;
  for (const s of sources) {
    const size = s.text.length + s.label.length + 20;
    if (used + size > MAX_CONTEXT_CHARS && kept.length >= 3) continue;
    kept.push({ ...s, text: used + size > MAX_CONTEXT_CHARS ? truncate(s.text, Math.max(500, MAX_CONTEXT_CHARS - used)) : s.text });
    used += size;
  }
  kept.forEach((s, i) => (s.marker = `S${i + 1}`));

  const scopeLine =
    contextLevel === 'OBJECT'
      ? `Object AI — focused on ${objects.find((o) => o.id === objectId)?.name || 'the selected object'} and its connected context, within project ${project.name}.`
      : contextLevel === 'APPLICATION'
        ? `Application AI — application "${application?.name}" of project ${project.name} (includes project-wide knowledge).`
        : `Project AI — overall knowledge of project ${project.name}.`;

  return { sources: kept, retrievalMode: mode, scopeLine, allowCode, settings };
}

function renderSources(sources) {
  if (!sources.length) return 'SOURCES: (none — no indexed company knowledge matched this question)';
  return `SOURCES:\n\n${sources.map((s) => `[${s.marker}] ${s.label}\n${s.text}`).join('\n\n---\n\n')}`;
}

export async function answerQuestion(user, conversation, question) {
  const ctx = await buildContext(user, conversation, question);
  const llm = getLLM(ctx.settings.model || undefined);
  const history = await prisma.aIMessage.findMany({
    where: { conversationId: conversation.id, error: null },
    orderBy: { createdAt: 'desc' },
    take: HISTORY_TURNS * 2 + 1,
    select: { role: true, content: true },
  });
  // The newest stored message is the current question; exclude it from history.
  const past = history.slice(1).reverse();

  const groundingNote =
    ctx.sources.length === 0
      ? 'No indexed company knowledge matched this question.'
      : `${ctx.sources.length} sources retrieved via ${ctx.retrievalMode === 'semantic' ? 'semantic + full-text' : 'keyword/full-text'} search.${ctx.allowCode ? '' : ' Source code content was withheld from the AI provider.'}`;

  if (!llm.configured) {
    const list = ctx.sources.map((s) => `- [${s.marker}] ${s.label}`).join('\n');
    return {
      content: `**The AI provider is not configured**, so no answer could be generated. An administrator must set \`GROQ_API_KEY\` and \`GROQ_MODEL\` on the server (see Settings → AI).\n\n${ctx.sources.length ? `These indexed sources match your question:\n\n${list}` : 'No indexed company knowledge matched your question either.'}`,
      sources: ctx.sources,
      error: 'LLM_NOT_CONFIGURED',
      groundingNote,
      retrievalMode: ctx.retrievalMode,
      provider: llm.id,
      model: llm.model || null,
    };
  }

  const buildMessages = (sources, histChars) => [
    { role: 'system', content: SYSTEM_PROMPT },
    ...past.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: truncate(m.content, histChars) })),
    {
      role: 'user',
      content: `CONTEXT SCOPE: ${ctx.scopeLine}\n\n${renderSources(sources)}\n\n=====\nQUESTION: ${question}\n\nAnswer using the sources above and cite them as [S#].`,
    },
  ];
  const isGptOss = /gpt-oss/i.test(llm.model || '');
  const extra = isGptOss ? { reasoning_effort: 'low' } : undefined;

  try {
    let result;
    try {
      result = await llm.chat({ messages: buildMessages(ctx.sources, 1500), temperature: ctx.settings.temperature ?? 0.2, maxTokens: ANSWER_MAX_TOKENS, extra });
    } catch (e) {
      if (e.kind !== 'too_large') throw e;
      // Shrink: keep the top sources within half the budget, drop most history, and retry once.
      // Sources keep their markers, so citations stay valid.
      let used = 0;
      ctx.sources = ctx.sources.filter((s, i) => {
        used += s.text.length + s.label.length + 20;
        return i < 2 || used <= MAX_CONTEXT_CHARS / 2;
      });
      past.splice(0, Math.max(0, past.length - 2));
      result = await llm.chat({ messages: buildMessages(ctx.sources, 600), temperature: ctx.settings.temperature ?? 0.2, maxTokens: 2000, extra });
    }
    return {
      content: result.content || 'The AI provider returned an empty answer. Please try rephrasing the question.',
      sources: ctx.sources,
      usage: result.usage,
      groundingNote,
      retrievalMode: ctx.retrievalMode,
      provider: llm.id,
      model: result.model,
    };
  } catch (e) {
    const msg = e instanceof LLMError ? e.message : 'The AI request failed unexpectedly.';
    if (!(e instanceof LLMError)) console.error('[ai]', e);
    return {
      content: `**The answer could not be generated.** ${msg}`,
      sources: ctx.sources,
      error: e.kind || 'error',
      groundingNote,
      retrievalMode: ctx.retrievalMode,
      provider: llm.id,
      model: llm.model,
    };
  }
}

// Normalises "[S1, S3]" / "[S1; S3]" into "[S1][S3]" so every citation renders as a link.
// Models differ in citation style: "【S3】", "【S3†L1-L4】", "[S3†source]", "[S1, S3]", "(S3)".
export function normalizeCitations(content) {
  return content
    .replace(/([\[【(])\s*[*_`]{1,2}\s*(S\d+)\s*[*_`]{1,2}\s*([\]】)])/g, '$1$2$3')
    .replace(/[【\[]\s*((?:S\d+[^\]】,;]*?\s*[,;]\s*)*S\d+)[^\]】]*[】\]]/g, (_, list) =>
      list
        .split(/[,;]/)
        .map((x) => x.match(/S\d+/)?.[0])
        .filter(Boolean)
        .map((m) => `[${m}]`)
        .join('')
    )
    .replace(/\((S\d+(?:\s*,\s*S\d+)*)\)/g, (_, list) => list.split(',').map((x) => `[${x.trim()}]`).join(''));
}

export function citedMarkers(content) {
  return new Set([...content.matchAll(/\[S(\d+)\]/g)].map((m) => `S${m[1]}`));
}
