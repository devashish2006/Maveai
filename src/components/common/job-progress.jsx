'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { apiFetch } from '@/lib/client-api';

// Polls /api/jobs/<key> while a background job runs; calls onDone once it finishes.
export function useJob(key, { onDone } = {}) {
  const [job, setJob] = useState(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const load = useCallback(async () => {
    if (!key) return null;
    const { job: j } = await apiFetch(`/api/jobs/${encodeURIComponent(key)}`);
    setJob(j);
    return j;
  }, [key]);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    apiFetch(`/api/jobs/${encodeURIComponent(key)}`)
      .then(({ job: j }) => !cancelled && setJob(j))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    if (job?.status !== 'running') return;
    const t = setTimeout(async () => {
      const j = await load().catch(() => null);
      if (j && j.status !== 'running') onDoneRef.current?.(j);
    }, 2000);
    return () => clearTimeout(t);
  }, [job, load]);

  return { job, setJob, refresh: load, running: job?.status === 'running' };
}

export function JobProgress({ job, className, compact }) {
  const [showLog, setShowLog] = useState(false);
  if (!job) return null;
  const running = job.status === 'running';
  const failed = job.status === 'failed';
  return (
    <div className={clsx('rounded-lg border p-3 text-[13px]', failed ? 'border-red-200 bg-red-50' : running ? 'border-accent/30 bg-accent-soft/40' : 'border-emerald-200 bg-emerald-50', className)}>
      <div className="flex items-start gap-2">
        {running ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-accent" /> : failed ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />}
        <div className="min-w-0 flex-1">
          <div className="font-medium text-navy-900">
            {job.label} {running ? `· ${job.progress}%` : failed ? 'failed' : 'completed'}
          </div>
          <div className={clsx('text-navy-600', compact && 'truncate')}>{job.message}</div>
          {running && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-violet-500 transition-all duration-700" style={{ width: `${Math.max(job.progress, 3)}%` }} />
            </div>
          )}
          {!compact && job.log?.length > 0 && (
            <button onClick={() => setShowLog((v) => !v)} className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-navy-500 hover:text-navy-800">
              {showLog ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />} Activity log
            </button>
          )}
          {showLog && <pre className="mt-1 max-h-48 overflow-auto rounded bg-white/70 p-2 font-mono text-[11px] leading-relaxed text-navy-600">{job.log.join('\n')}</pre>}
        </div>
      </div>
    </div>
  );
}
