import { PARTNER_STATUS_LABEL, type PartnerStatus } from '@/api/partners';

function PartnerStatusBadge({ status }: { status: PartnerStatus }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[status]}`}>
      {PARTNER_STATUS_LABEL[status]}
    </span>
  );
}

const STATUS_CLASS: Record<PartnerStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  SUSPENDED: 'bg-amber-50 text-amber-700',
  CLOSED: 'bg-slate-100 text-slate-500',
};

export default PartnerStatusBadge;
