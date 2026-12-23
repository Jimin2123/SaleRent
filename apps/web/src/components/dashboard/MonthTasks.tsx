import { Link } from 'react-router';

import type { MeterReadingList } from '@/api/meterReadings';
import type { ReceivableList } from '@/api/payments';
import type { RentalInvoiceList } from '@/api/rentalInvoices';
import useFetch from '@/hooks/useFetch';
import { formatWon } from '@/utils/format';
import { thisMonth } from '@/utils/month';

// 이번 달 검침, 청구서, 받을 돈. 누르면 남은 것만 거른 목록으로 간다
function MonthTasks() {
  const month = thisMonth();
  const readings = useFetch<MeterReadingList>('/meter-readings', { month, size: 1 }, '검침을 불러오지 못했습니다');
  const invoices = useFetch<RentalInvoiceList>('/rental-invoices', { month, size: 1 }, '청구서를 불러오지 못했습니다');
  const receivables = useFetch<ReceivableList>('/receivables', { size: 1 }, '받을 돈을 불러오지 못했습니다');

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <TaskCard
        title="검침"
        to="/meter-readings?status=UNREAD"
        error={readings.error}
        {...readingTask(readings.data)}
      />
      <TaskCard
        title="청구서"
        to="/rental-invoices?status=DRAFT"
        error={invoices.error}
        {...invoiceTask(invoices.data)}
      />
      <TaskCard
        title="받을 돈"
        to={receivables.data?.overdueAmount ? '/payments?status=OVERDUE' : '/payments'}
        error={receivables.error}
        {...receivableTask(receivables.data)}
      />
    </div>
  );
}

interface Task {
  value: string;
  detail: string;
  // 기한이 지난 돈이 있으면 설명을 빨갛게 보여 준다
  urgent?: boolean;
}

function TaskCard({ title, to, error, value, detail, urgent }: Task & { title: string; to: string; error: string }) {
  return (
    <Link
      to={to}
      className="block rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-300 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
    >
      <h2 className="text-sm font-bold text-slate-500">{title}</h2>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {error}
        </p>
      ) : (
        <>
          <p className="mt-2 text-xl font-extrabold tracking-tight text-slate-950">{value}</p>
          <p className={`mt-1 text-sm ${urgent ? 'font-medium text-red-600' : 'text-slate-500'}`}>{detail}</p>
        </>
      )}
    </Link>
  );
}

const LOADING: Task = { value: '…', detail: '불러오는 중' };

function readingTask(list: MeterReadingList | null): Task {
  if (!list) return LOADING;
  const { targetCount, readCount } = list;
  if (targetCount === 0) return { value: '없음', detail: '이번 달에 검침할 장비가 없어요' };
  if (readCount === targetCount) return { value: '모두 끝', detail: `${targetCount}대를 모두 검침했어요` };
  return { value: `${targetCount - readCount}대 남음`, detail: `${targetCount}대 중 ${readCount}대 검침` };
}

function invoiceTask(list: RentalInvoiceList | null): Task {
  if (!list) return LOADING;
  const { partnerCount, confirmedCount } = list;
  if (partnerCount === 0) return { value: '없음', detail: '이번 달에 청구할 거래처가 없어요' };
  if (confirmedCount === partnerCount) return { value: '모두 끝', detail: `${partnerCount}곳을 모두 확정했어요` };
  return { value: `${partnerCount - confirmedCount}곳 남음`, detail: `${partnerCount}곳 중 ${confirmedCount}곳 확정` };
}

function receivableTask(list: ReceivableList | null): Task {
  if (!list) return LOADING;
  const { unpaidAmount, overdueAmount } = list;
  if (unpaidAmount === 0) return { value: '없음', detail: '확정한 청구서의 돈을 모두 받았어요' };
  if (overdueAmount === 0) return { value: formatWon(unpaidAmount), detail: '기한이 지난 돈은 없어요' };
  return { value: formatWon(unpaidAmount), detail: `${formatWon(overdueAmount)}은 기한이 지났어요`, urgent: true };
}

export default MonthTasks;
