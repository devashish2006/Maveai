'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, FileText, Lock } from 'lucide-react';
import { Card, EmptyState, Select } from '@/components/ui';
import { CategoryBadge, ProcessingBadge, ReviewBadge } from '@/components/badges';
import { DOCUMENT_CATEGORIES, PROCESSING_STATUS, REVIEW_STATUS, href } from '@/lib/constants';
import { formatDate, formatBytes } from '@/lib/format';

export function DocumentTable({ documents, applications = [], showAppFilter = true, uploadAction }) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [review, setReview] = useState('');
  const [appId, setAppId] = useState('');

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return documents.filter((d) => {
      if (category && d.category !== category) return false;
      if (status && d.processingStatus !== status) return false;
      if (review && d.reviewStatus !== review) return false;
      if (appId === '__none' ? d.applicationId : appId && d.applicationId !== appId) return false;
      if (!s) return true;
      return [d.title, d.description, d.fileName, d.uploadedBy?.name].filter(Boolean).join(' ').toLowerCase().includes(s);
    });
  }, [documents, q, category, status, review, appId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by title, description, file name, uploader…"
            className="h-9 w-full rounded-md border border-line-strong bg-white pl-9 pr-3 text-[13px] shadow-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
        {showAppFilter && (
          <Select value={appId} onChange={(e) => setAppId(e.target.value)} className="w-40">
            <option value="">All applications</option>
            <option value="__none">Project-wide</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-48">
          <option value="">All categories</option>
          {Object.entries(DOCUMENT_CATEGORIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-36">
          <option value="">Any processing</option>
          {Object.entries(PROCESSING_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <Select value={review} onChange={(e) => setReview(e.target.value)} className="w-36">
          <option value="">Any review</option>
          {Object.entries(REVIEW_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        {uploadAction}
      </div>
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title={documents.length ? 'No documents match your filters' : 'No documents yet'}
            description={documents.length ? 'Clear filters to see all documents.' : 'Upload functional and technical specifications, ABAP/UI5 exports, SOPs and more.'}
          />
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[13px]">
            <thead className="border-b border-line bg-canvas/60 text-xs text-navy-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Document</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium">Application</th>
                <th className="px-3 py-2.5 font-medium">Version</th>
                <th className="px-3 py-2.5 font-medium">Processing</th>
                <th className="px-3 py-2.5 font-medium">Review</th>
                <th className="px-3 py-2.5 font-medium">Uploaded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-canvas/50">
                  <td className="max-w-[340px] px-5 py-2.5">
                    <Link href={href.document(d.id)} className="flex items-center gap-1.5 font-medium text-navy-900 hover:text-accent">
                      {d.confidentiality === 'RESTRICTED' && <Lock className="size-3 text-amber-600" />}
                      <span className="truncate">{d.title}</span>
                    </Link>
                    <div className="truncate text-xs text-navy-500">
                      {d.fileName} · {formatBytes(d.fileSize)}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <CategoryBadge category={d.category} />
                  </td>
                  <td className="px-3 py-2.5 text-xs text-navy-600">{d.application?.name || 'Project-wide'}</td>
                  <td className="px-3 py-2.5 text-xs text-navy-600">v{d.currentVersion}</td>
                  <td className="px-3 py-2.5">
                    <ProcessingBadge status={d.processingStatus} />
                  </td>
                  <td className="px-3 py-2.5">
                    <ReviewBadge status={d.reviewStatus} />
                  </td>
                  <td className="px-3 py-2.5 text-xs text-navy-500">
                    {d.uploadedBy?.name || '—'}
                    <div>{formatDate(d.createdAt)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
