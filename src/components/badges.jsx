import { Badge } from '@/components/ui';
import { OBJECT_TYPES, VERIFICATION, PROCESSING_STATUS, REVIEW_STATUS, DOCUMENT_CATEGORIES, RELATIONSHIP_ORIGINS } from '@/lib/constants';

export function VerificationBadge({ status }) {
  const v = VERIFICATION[status] || VERIFICATION.UNVERIFIED;
  return <Badge tone={v.tone}>{v.label}</Badge>;
}

export function ProcessingBadge({ status }) {
  const v = PROCESSING_STATUS[status] || PROCESSING_STATUS.PENDING;
  return <Badge tone={v.tone}>{v.label}</Badge>;
}

export function ReviewBadge({ status }) {
  const v = REVIEW_STATUS[status] || REVIEW_STATUS.DRAFT;
  return <Badge tone={v.tone}>{v.label}</Badge>;
}

export function CategoryBadge({ category }) {
  return <Badge tone="blue">{DOCUMENT_CATEGORIES[category] || category}</Badge>;
}

export function OriginBadge({ origin }) {
  return <Badge tone="gray">{RELATIONSHIP_ORIGINS[origin] || origin}</Badge>;
}

export function ObjectTypeBadge({ type, short }) {
  const t = OBJECT_TYPES[type];
  if (!t) return <Badge>{type}</Badge>;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-1.5 py-0.5 text-[11px] font-medium text-navy-700 whitespace-nowrap"
    >
      <span className="size-2 rounded-full" style={{ background: t.color }} />
      {short ? t.short : t.label}
    </span>
  );
}
