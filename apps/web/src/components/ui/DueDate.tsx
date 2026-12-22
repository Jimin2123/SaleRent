import { today } from '@/api/rentalContracts';

interface DueDateProps {
  // YYYY-MM-DD. 없으면 —
  date: string | null;
  // 끝난 일이면 false. 오늘·지남을 표시하지 않는다
  active?: boolean;
}

// 가야 하는 날. 오늘이거나 지났으면 함께 표시한다
function DueDate({ date, active = true }: DueDateProps) {
  if (!date) return '—';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {date}
      {active && date === today() && (
        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-600">오늘</span>
      )}
      {active && date < today() && (
        <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">지남</span>
      )}
    </span>
  );
}

export default DueDate;
