'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import clsx from 'clsx';

function parseHash(hash) {
  const m = /^#L(\d+)(?:-L?(\d+))?$/.exec(hash || '');
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}

// Line-numbered source viewer. Supports #L10-L20 anchors (used by AI citations).
export function CodeViewer({ code, language, fileName, maxHeight = 640, startLine = 1, highlight }) {
  const lines = useMemo(() => (code || '').replace(/\r\n/g, '\n').split('\n'), [code]);
  const [range, setRange] = useState(highlight || null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const apply = () => {
      const r = parseHash(window.location.hash);
      if (r) {
        setRange(r);
        setTimeout(() => document.getElementById(`L${r[0]}`)?.scrollIntoView({ block: 'center' }), 50);
      }
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);

  if (!code) return <p className="px-4 py-6 text-center text-[13px] text-navy-400">No source available.</p>;

  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <div className="flex items-center justify-between border-b border-line bg-canvas px-3 py-1.5 text-xs text-navy-500">
        <span className="font-mono">
          {fileName || 'source'} {language && <span className="ml-1 rounded bg-white px-1 py-px text-[10px] uppercase ring-1 ring-line">{language}</span>}
        </span>
        <span className="flex items-center gap-3">
          {lines.length} lines
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1 hover:text-navy-900"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
          </button>
        </span>
      </div>
      <div className="overflow-auto bg-white" style={{ maxHeight }}>
        <table className="w-full border-collapse font-mono text-[12px] leading-[1.6]">
          <tbody>
            {lines.map((l, i) => {
              const n = i + startLine;
              const hl = range && n >= range[0] && n <= range[1];
              return (
                <tr key={i} id={`L${n}`} className={clsx('code-line', hl && 'hl')}>
                  <td className="w-12 select-none border-r border-line bg-canvas/70 px-2 text-right align-top text-navy-400">
                    <a href={`#L${n}`} className="hover:text-accent">
                      {n}
                    </a>
                  </td>
                  <td className="whitespace-pre px-3 text-navy-900">{l || ' '}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
