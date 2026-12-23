import { SALE_STATUS_LABEL, type SaleStatus } from '@/api/sales';

function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_CLASS[status]}`}>
      {SALE_STATUS_LABEL[status]}
    </span>
  );
}

const STATUS_CLASS: Record<SaleStatus, string> = {
  WAITING: 'bg-amber-50 text-amber-700',
  SHIPPED: 'bg-emerald-50 text-emerald-700',
  CANCELED: 'bg-slate-100 text-slate-500',
};

export default SaleStatusBadge;
