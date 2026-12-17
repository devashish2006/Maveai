import Link from 'next/link';
import { Workflow } from 'lucide-react';
import { Card, EmptyState } from '@/components/ui';
import { VerificationBadge } from '@/components/badges';
import { href } from '@/lib/constants';
import { formatDate } from '@/lib/format';

export function ProcessTable({ processes, showApp = true, emptyAction }) {
  if (!processes.length) {
    return (
      <Card>
        <EmptyState icon={Workflow} title="No business processes yet" description="Create a process to document its steps, rules and related technical objects." action={emptyAction} />
      </Card>
    );
  }
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-left text-[13px]">
        <thead className="border-b border-line bg-canvas/60 text-xs text-navy-500">
          <tr>
            <th className="px-5 py-2.5 font-medium">Process</th>
            {showApp && <th className="px-3 py-2.5 font-medium">Application</th>}
            <th className="px-3 py-2.5 font-medium">Steps</th>
            <th className="px-3 py-2.5 font-medium">Linked objects</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 font-medium">Updated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {processes.map((p) => (
            <tr key={p.id} className="hover:bg-canvas/50">
              <td className="px-5 py-3">
                <Link href={href.process(p.id)} className="font-medium text-navy-900 hover:text-accent">
                  {p.name}
                </Link>
                {p.purpose && <div className="line-clamp-1 max-w-xl text-xs text-navy-500">{p.purpose}</div>}
              </td>
              {showApp && <td className="px-3 py-3 text-navy-700">{p.application?.name}</td>}
              <td className="px-3 py-3 text-navy-700">{p._count?.steps ?? 0}</td>
              <td className="px-3 py-3 text-navy-700">{p._count?.technicalObjects ?? 0}</td>
              <td className="px-3 py-3">
                <VerificationBadge status={p.status} />
              </td>
              <td className="px-3 py-3 text-navy-500">{formatDate(p.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
