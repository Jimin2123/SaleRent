import { Link } from 'react-router';

import type { MeterReadingList } from '@/api/meterReadings';
import type { RentalInvoiceList } from '@/api/rentalInvoices';
import useFetch from '@/hooks/useFetch';
import { monthLabel, shiftMonth, thisMonth } from '@/utils/month';

// 지난달 검침이나 청구서가 남아 있을 때만 보인다. 달이 바뀌면 이번 달 숫자에서 빠져 놓치기 쉽다
function LastMonthNotice() {
  const month = shiftMonth(thisMonth(), -1);
  const { data: readings } = useFetch<MeterReadingList>('/meter-readings', { month, size: 1 }, '');
  const { data: invoices } = useFetch<RentalInvoiceList>('/rental-invoices', { month, size: 1 }, '');
  const unreadCount = readings ? readings.targetCount - readings.readCount : 0;
  const draftCount = invoices ? invoices.partnerCount - invoices.confirmedCount : 0;

  if (unreadCount === 0 && draftCount === 0) return null;
  return (
    <p
      role="status"
      className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-slate-950"
    >
      <span>{monthLabel(month)}에 끝내지 못한 일이 있어요</span>
      {unreadCount > 0 && (
        <Link to={`/meter-readings?month=${month}&status=UNREAD`} className={LINK}>
          검침 {unreadCount}대
        </Link>
      )}
      {draftCount > 0 && (
        <Link to={`/rental-invoices?month=${month}&status=DRAFT`} className={LINK}>
          청구서 {draftCount}곳
        </Link>
      )}
    </p>
  );
}

const LINK = 'font-semibold text-indigo-600 hover:underline';

export default LastMonthNotice;
