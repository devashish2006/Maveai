import 'server-only';
import path from 'node:path';
import { prisma } from '@/lib/prisma';
import { getLLM, LLMError } from '@/lib/ai/llm';
import { getAISettings } from '@/lib/settings';
import { OBJECT_TYPES, RELATIONSHIP_TYPE_KEYS } from '@/lib/constants';

// Builds a *suggested* relationship graph from indexed knowledge:
//   1. Code analysis — explicit references in uploaded code (CALL FUNCTION, SELECT,
//      UPDATE, OData service URLs, view → controller bindings, provider usage).
//   2. AI reading — the LLM reads specifications/API docs/test docs and proposes
//      relationships *between objects that already exist in the catalog*.
// Every result is stored as origin AUTO_SUGGESTED / status SUGGESTED; an admin
// accepts (→ VERIFIED), edits or rejects it. Rejections are remembered.

const REJECT_KEY = 'graph-rejections';
const relKey = (s, t, type) => `${s}|${t}|${type}`;
const TABLE_TYPES = ['SAP_TABLE', 'SAP_STRUCTURE'];

export async function getRejections() {
  const row = await prisma.appSetting.findUnique({ where: { key: REJECT_KEY } });
  return new Set(row?.value?.keys || []);
}

export async function addRejections(keys) {
  const all = await getRejections();
  keys.forEach((k) => all.add(k));
  const value = { keys: [...all].slice(-5000) };
  await prisma.appSetting.upsert({ where: { key: REJECT_KEY }, update: { value }, create: { key: REJECT_KEY, value } });
}

// Direction/type conventions shared by code analysis and the LLM prompt.
const CONVENTIONS = `Direction conventions (source → target):
- UI5 View BELONGS_TO UI5 Application; UI5 Controller BELONGS_TO UI5 Application
- UI5 View USES UI5 Controller; UI5 Controller USES Data Provider / UI5 Model
- Data Provider or UI5 Controller CALLS API / entity set; Data Provider INVOKES OData Service
- API / entity set BELONGS_TO OData Service; API INVOKES Function Module (the backend logic it triggers)
- OData Service INVOKES ABAP Class (DPC_EXT); ABAP Class CALLS Function Module
- Function Module / Program CALLS Function Module / BAPI; Function Module READS / UPDATES SAP Table; Function Module USES SAP Structure
- BAPI UPDATES / READS SAP Table when a source states it
- External REST API: Function Module CALLS API`;

function plausible(type, s, t) {
  if (s.id === t.id) return false;
  if ((type === 'READS' || type === 'UPDATES') && !TABLE_TYPES.includes(t.type)) return false;
  if (type === 'CALLS' && TABLE_TYPES.includes(t.type)) return false;
  if (TABLE_TYPES.includes(s.type) && type !== 'BELONGS_TO' && type !== 'USES') return false;
  return true;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text, name) => new RegExp(`(^|[^\\w])${escapeRe(name)}([^\\w]|$)`, 'i').test(text);

// Keeps only paragraphs/table rows that mention at least one catalog object, so
// each LLM call stays small (rate limits) and focused.
function relevantBatches(text, names, maxChars = 6500, maxBatches = 2) {
  const blocks = text.split(/\n\s*\n|(?=\n#{1,4} )/).map((b) => b.trim()).filter(Boolean);
  const keep = [];
  for (const b of blocks) {
    const lines = b.split('\n');
    const relevant = lines.filter((l) => /^#/.test(l) || names.some((n) => mentions(l, n)));
    if (relevant.some((l) => !/^#/.test(l))) keep.push(relevant.join('\n'));
  }
  const batches = [];
  let cur = '';
  for (const k of keep) {
    if (cur.length + k.length > maxChars && cur) {
      batches.push(cur);
      cur = '';
    }
    cur += `${k.slice(0, maxChars)}\n\n`;
  }
  if (cur.trim()) batches.push(cur);
  return batches.slice(0, maxBatches);
}

function parseJsonLoose(content) {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(content.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function chatWithBackoff(llm, args, report) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await llm.chat(args);
    } catch (e) {
      if (!(e instanceof LLMError) || e.kind !== 'rate_limit' || attempt === 5) throw e;
      const wait = Math.min(Math.max(Number(e.retryAfter) || 20, 5), 65);
      await report(`Groq rate limit reached — waiting ${wait}s before continuing…`);
      await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
    }
  }
}

export async function buildGraphWithAI(user, { projectId, applicationId = null, useLLM = true }, report = async () => {}) {
  const settings = await getAISettings();
  const llm = getLLM(settings.model || undefined);
  const objects = await prisma.technicalObject.findMany({ where: { projectId }, select: { id: true, name: true, type: true } });
  if (!objects.length) throw new Error('No technical objects in this project yet — create or import objects first.');
  const byName = new Map(objects.map((o) => [o.name.toUpperCase(), o]));
  const names = objects.map((o) => o.name);
  const existingRels = await prisma.objectRelationship.findMany({ where: { source: { projectId } }, select: { sourceId: true, targetId: true, type: true } });
  const existing = new Set(existingRels.map((r) => relKey(r.sourceId, r.targetId, r.type)));
  const existingPairs = new Set(existingRels.map((r) => `${r.sourceId}|${r.targetId}`));
  const rejected = await getRejections();

  const candidates = new Map();
  const add = (s, t, type, confidence, evidence, method) => {
    if (!s || !t || !RELATIONSHIP_TYPE_KEYS.includes(type) || !plausible(type, s, t)) return false;
    const k = relKey(s.id, t.id, type);
    const prev = candidates.get(k);
    if (!prev || prev.confidence < confidence) candidates.set(k, { sourceId: s.id, targetId: t.id, type, confidence, evidence, method, label: `${s.name} -${type}-> ${t.name}` });
    return true;
  };

  // RESTRICTED documents are skipped: the evidence stored on a relationship is visible to every
  // project member, so it must only come from documents they can all read.
  const docWhere = { projectId, processingStatus: 'INDEXED', confidentiality: 'INTERNAL', ...(applicationId ? { OR: [{ applicationId }, { applicationId: null }] } : {}) };
  const docs = await prisma.document.findMany({ where: docWhere, select: { id: true, title: true, category: true, currentVersion: true }, orderBy: { createdAt: 'asc' } });
  await report(`Reading ${docs.length} indexed documents against ${objects.length} catalog objects…`, 3);

  // ── 1. Code analysis ────────────────────────────────────────────────────────
  let codeFound = 0;
  const structures = objects.filter((o) => o.type === 'SAP_STRUCTURE');
  const providers = objects.filter((o) => o.type === 'DATA_PROVIDER' || o.type === 'UI5_MODEL');
  for (const d of docs) {
    const version = await prisma.documentVersion.findFirst({ where: { documentId: d.id, version: d.currentVersion }, select: { id: true, metadata: true } });
    const files = version?.metadata?.files || [];
    if (!files.length) continue;
    const contents = Object.fromEntries((await prisma.codeFile.findMany({ where: { versionId: version.id }, select: { path: true, content: true } })).map((c) => [c.path, c.content]));
    const appInDoc = files.flatMap((f) => f.defined || []).find((x) => x.type === 'UI5_APPLICATION');
    const appObj = appInDoc && byName.get(appInDoc.name.toUpperCase());
    for (const f of files) {
      const base = path.basename(f.path);
      const src = [...(f.defined || []).map((x) => x.name), base].map((n) => byName.get(n.toUpperCase())).find(Boolean);
      if (!src) continue;
      const ev = (what) => `Code analysis: ${what} in ${f.path}`;
      const hit = (t, type, what) => add(src, t, type, 0.95, ev(what), 'code') && codeFound++;
      for (const n of f.calls || []) hit(byName.get(n), 'CALLS', `CALL FUNCTION '${n}'`);
      for (const n of f.reads || []) hit(byName.get(n), 'READS', `SELECT … FROM ${n}`);
      for (const n of f.updates || []) hit(byName.get(n), 'UPDATES', `UPDATE/INSERT/MODIFY ${n}`);
      for (const n of f.services || []) hit(byName.get(n), src.type === 'UI5_APPLICATION' ? 'USES' : 'INVOKES', `OData service ${n}`);
      for (const ref of f.controllerRefs || []) hit(byName.get(`${ref.split('.').pop()}.controller.js`.toUpperCase()), 'USES', `controllerName="${ref}"`);
      if (appObj && ['UI5_VIEW', 'UI5_CONTROLLER', 'DATA_PROVIDER'].includes(src.type)) hit(appObj, 'BELONGS_TO', `file of app ${appObj.name}`);
      const content = contents[f.path] || '';
      if (f.language === 'abap') for (const s of structures) if (mentions(content, s.name)) hit(s, 'USES', `TYPE/STRUCTURE ${s.name}`);
      if (f.language === 'javascript' && src.type !== 'DATA_PROVIDER')
        for (const pr of providers) if (pr.id !== src.id && mentions(content, pr.name.replace(/\.js$/i, ''))) hit(pr, 'USES', `reference to ${pr.name}`);
    }
  }
  await report(`Code analysis found ${codeFound} references`, 15);

  // ── 2. AI reading of documentation ─────────────────────────────────────────
  let aiFound = 0;
  let llmCalls = 0;
  const errors = [];
  const textDocs = docs.filter((d) => d.category !== 'CODE');
  if (useLLM && !llm.configured) errors.push('AI provider not configured — only code analysis was used.');
  if (useLLM && llm.configured && textDocs.length) {
    const catalog = Object.entries(
      objects.reduce((acc, o) => {
        (acc[OBJECT_TYPES[o.type]?.label || o.type] ||= []).push(o.name);
        return acc;
      }, {})
    )
      .map(([t, list]) => `${t}: ${list.join(', ')}`)
      .join('\n');
    const system = `You extract technical relationships between SAP / SAPUI5 objects from company documentation for an engineering knowledge graph.
Rules:
- Use ONLY object names that appear exactly in the CATALOG. Never invent objects.
- Only output relationships that the DOCUMENT EXCERPT states or clearly describes (e.g. "X calls Y", "Y is read by X", a caller/callee table row). Do not guess from naming patterns alone.
- Objects that are merely listed together (e.g. an "Objects" column of a test case, a list of tables) are NOT a relationship.
- Give each source/target pair at most one relationship (the most specific type).
- Relationship types: ${RELATIONSHIP_TYPE_KEYS.filter((t) => t !== 'DESCRIBES').join(', ')}.
${CONVENTIONS}
- "evidence" must be a short quote or paraphrase (max 160 chars) of the excerpt that supports the relationship.
- "confidence" between 0 and 1.
Respond with JSON only: {"relationships":[{"source":"","type":"","target":"","evidence":"","confidence":0.0}]}`;
    const extra = /gpt-oss/i.test(llm.model) ? { reasoning_effort: 'low' } : undefined;

    for (const [i, d] of textDocs.entries()) {
      const version = await prisma.documentVersion.findFirst({ where: { documentId: d.id, version: d.currentVersion }, select: { extractedText: true } });
      const text = version?.extractedText || '';
      const docNames = names.filter((n) => mentions(text, n));
      if (docNames.length < 2) continue;
      const batches = relevantBatches(text, docNames);
      for (const batch of batches) {
        await report(`AI reading “${d.title}”${batches.length > 1 ? ' (part)' : ''}…`, 15 + (i / textDocs.length) * 80);
        try {
          llmCalls++;
          const res = await chatWithBackoff(
            llm,
            {
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: `CATALOG (object names by type):\n${catalog}\n\nDOCUMENT: ${d.title}\nEXCERPT:\n${batch}` },
              ],
              temperature: 0,
              maxTokens: 3000,
              extra,
            },
            report
          );
          const parsed = parseJsonLoose(res.content);
          for (const r of parsed?.relationships || []) {
            const s = byName.get(String(r.source || '').trim().toUpperCase());
            const t = byName.get(String(r.target || '').trim().toUpperCase());
            const type = String(r.type || '').toUpperCase();
            // Both objects must actually be mentioned in the excerpt the model saw.
            if (!s || !t || !mentions(batch, s.name) || !mentions(batch, t.name)) continue;
            const conf = Math.min(Math.max(Number(r.confidence) || 0.7, 0), 1);
            if (conf < 0.5) continue;
            const evidence = `AI (${Math.round(conf * 100)}%) from “${d.title}”: ${String(r.evidence || '').slice(0, 200)}`;
            if (add(s, t, type, conf, evidence, 'ai')) aiFound++;
          }
        } catch (e) {
          errors.push(`${d.title}: ${e.message}`);
          await report(`Skipped “${d.title}”: ${e.message}`);
          if (e instanceof LLMError && e.kind === 'config') break;
        }
      }
    }
  }

  // ── 3. Persist as suggestions ──────────────────────────────────────────────
  // Code evidence is kept as is. AI suggestions: one per object pair (most confident
  // type), and none for pairs already covered by code evidence or an existing relationship.
  let created = 0;
  let skippedExisting = 0;
  let skippedRejected = 0;
  const pairOf = (c) => `${c.sourceId}|${c.targetId}`;
  const final = new Map([...candidates].filter(([, c]) => c.method === 'code'));
  const codePairs = new Set([...final.values()].map(pairOf));
  const aiBest = new Map();
  for (const [k, c] of candidates) {
    if (c.method !== 'ai') continue;
    const rev = `${c.targetId}|${c.sourceId}`;
    // Skip pairs already known in either direction (a reversed AI guess is a common error).
    if (codePairs.has(pairOf(c)) || existingPairs.has(pairOf(c)) || codePairs.has(rev) || existingPairs.has(rev)) {
      skippedExisting++;
      continue;
    }
    const cur = aiBest.get(pairOf(c));
    if (!cur || cur[1].confidence < c.confidence) aiBest.set(pairOf(c), [k, c]);
  }
  for (const [pair, [, c]] of [...aiBest]) {
    const revPair = `${c.targetId}|${c.sourceId}`;
    const other = aiBest.get(revPair);
    if (other && (other[1].confidence > c.confidence || (other[1].confidence === c.confidence && pair > revPair))) aiBest.delete(pair);
  }
  for (const [k, c] of aiBest.values()) final.set(k, c);
  for (const [k, c] of final) {
    if (existing.has(k)) {
      skippedExisting++;
      continue;
    }
    if (rejected.has(k)) {
      skippedRejected++;
      continue;
    }
    await prisma.objectRelationship.create({
      data: { sourceId: c.sourceId, targetId: c.targetId, type: c.type, origin: 'AUTO_SUGGESTED', status: 'SUGGESTED', description: c.evidence.slice(0, 600), createdById: user.id },
    });
    created++;
  }
  const summary = `AI graph build finished: ${created} new suggested relationships (${codeFound} code references, ${aiFound} from documents via ${llmCalls} AI calls)${skippedExisting ? `, ${skippedExisting} already existed` : ''}${skippedRejected ? `, ${skippedRejected} previously rejected` : ''}${errors.length ? `, ${errors.length} warnings` : ''}.`;
  return { summary, created, codeFound, aiFound, llmCalls, skippedExisting, skippedRejected, errors: errors.slice(0, 20) };
}
