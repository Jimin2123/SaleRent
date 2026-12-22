import { dateOnly } from '@/api/assets';
import { today } from '@/api/rentalContracts';
import type { ServiceRequestItem } from '@/api/serviceRequests';

// 방문 예정일. 진행 중인데 오늘이거나 지났으면 함께 표시한다
function VisitDue({ request }: { request: Pick<ServiceRequestItem, 'status' | 'visitDueOn'> }) {
  const date = dateOnly(request.visitDueOn);
  if (!date) return '—';
  const isOpen = request.status === 'OPEN';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {date}
      {isOpen && date === today() && (
        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-600">오늘</span>
      )}
      {isOpen && date < today() && (
        <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">지남</span>
      )}
    </span>
  );
}

export default VisitDue;
