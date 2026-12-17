'use client';

import { useRouter, usePathname } from 'next/navigation';
import { Select } from '@/components/ui';

export function AppFilter({ applications, value }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Select value={value} onChange={(e) => router.push(e.target.value ? `${pathname}?app=${e.target.value}` : pathname)} className="w-56">
      <option value="">All applications</option>
      {applications.map((a) => (
        <option key={a.id} value={a.id}>
          {a.project.key} › {a.name}
        </option>
      ))}
    </Select>
  );
}
