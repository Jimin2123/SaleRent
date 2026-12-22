import { RENTAL_INVOICE_STATUS_LABEL, type RentalInvoiceStatus } from '@/api/rentalInvoices';

interface RentalInvoiceStatusBadgeProps {
  status: RentalInvoiceStatus;
  // 검침이 빠진 장비 수
  missingCount: number;
}

function RentalInvoiceStatusBadge({ status, missingCount }: RentalInvoiceStatusBadgeProps) {
  return (
    <span className="inline-flex gap-1 whitespace-nowrap">
      <span
        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
          status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
        }`}
      >
        {RENTAL_INVOICE_STATUS_LABEL[status]}
      </span>
      {missingCount > 0 && (
        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
          검침 빠짐 {missingCount}대
        </span>
      )}
    </span>
  );
}

export default RentalInvoiceStatusBadge;
