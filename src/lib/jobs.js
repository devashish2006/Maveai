import 'server-only';
import { prisma } from '@/lib/prisma';
import { HttpError } from '@/lib/http';

// Minimal background-job runner for long tasks (demo data load, AI graph build).
// State lives in AppSetting (key "job:<key>") so any request can poll progress.
// Runs inside the Node server process: suitable for `next start` / a long-running
// container. On serverless hosts move these to a queue/worker (see TODO.md).

const running = new Set();
const dbKey = (key) => `job:${key}`;

async function save(key, value) {
  await prisma.appSetting.upsert({ where: { key: dbKey(key) }, update: { value }, create: { key: dbKey(key), value } });
}

export async function getJob(key) {
  const row = await prisma.appSetting.findUnique({ where: { key: dbKey(key) } });
  const job = row?.value || null;
  // A "running" job that this process does not know about was interrupted by a restart.
  if (job?.status === 'running' && !running.has(key)) return { ...job, status: 'failed', message: 'Interrupted (server restarted). Start it again.' };
  return job;
}

export function isRunning(key) {
  return running.has(key);
}

export async function startJob(key, label, fn) {
  if (running.has(key)) throw new HttpError(409, `${label} is already running`);
  running.add(key);
  const state = { key, label, status: 'running', progress: 0, message: 'Starting…', log: [], startedAt: new Date().toISOString(), finishedAt: null, result: null, error: null };
  await save(key, state);
  let lastSave = 0;
  const report = async (message, progress) => {
    state.message = message;
    if (typeof progress === 'number') state.progress = Math.max(0, Math.min(99, Math.round(progress)));
    state.log = [...state.log, `${new Date().toISOString().slice(11, 19)}  ${message}`].slice(-60);
    if (Date.now() - lastSave > 1200) {
      lastSave = Date.now();
      await save(key, state).catch(() => {});
    }
  };
  (async () => {
    try {
      state.result = (await fn(report)) || null;
      state.status = 'done';
      state.progress = 100;
      state.message = state.result?.summary || 'Completed';
    } catch (e) {
      console.error(`[job ${key}]`, e);
      state.status = 'failed';
      state.error = e.message;
      state.message = e.message;
    } finally {
      state.finishedAt = new Date().toISOString();
      running.delete(key);
      await save(key, state).catch((e) => console.error('[job save]', e));
    }
  })();
  return state;
}
