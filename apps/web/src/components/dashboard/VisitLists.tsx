import { Link } from 'react-router';

import { dateOnly } from '@/api/assets';
import type { DueInspectionList } from '@/api/inspections';
import type { ServiceRequestList } from '@/api/serviceRequests';
import Card from '@/components/ui/Card';
import DueDate from '@/components/ui/DueDate';
import useFetch from '@/hooks/useFetch';

// 끝나지 않은 AS와 정기점검할 곳. 급한 순서로 몇 곳만 보여 준다
function VisitLists() {
  const services = useFetch<ServiceRequestList>(
    '/service-requests',
    { status: 'UNFINISHED', size: LIST_SIZE },
    'AS를 불러오지 못했습니다',
  );
  const inspections = useFetch<DueInspectionList>(
    '/inspections/due',
    { size: LIST_SIZE },
    '점검할 곳을 불러오지 못했습니다',
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <VisitCard
        title="끝나지 않은 AS"
        allTo="/service-requests"
        error={services.error}
        emptyText="끝나지 않은 AS가 없습니다"
        visits={services.data?.items.map((request) => ({
          id: request.id,
          to: `/service-requests/${request.id}`,
          name: request.partner.name,
          detail: `${request.symptom} · ${request.assigneeMember?.user.name ?? '담당 미정'}`,
          date: dateOnly(request.visitDueOn),
        }))}
      />
      <VisitCard
        title="정기점검"
        allTo="/inspections"
        error={inspections.error}
        emptyText="점검할 곳이 없습니다"
        visits={inspections.data?.items.map((due) => ({
          id: due.id,
          to: `/rental-contracts/${due.id}`,
          name: due.partner.name,
          detail: `${due.itemCount}대 · ${due.partner.managerMember?.user.name ?? '담당 미정'}`,
          date: dateOnly(due.nextInspectionOn),
        }))}
      />
    </div>
  );
}

interface VisitCardProps {
  title: string;
  allTo: string;
  error: string;
  emptyText: string;
  // 없으면 불러오는 중
  visits?: { id: string; to: string; name: string; detail: string; date: string | null }[];
}

function VisitCard({ title, allTo, error, emptyText, visits }: VisitCardProps) {
  return (
    <Card
      title={title}
      flush
      actions={
        <Link
          to={allTo}
          aria-label={`${title} 모두 보기`}
          className="text-sm font-medium text-slate-500 hover:text-indigo-600"
        >
          모두 보기
        </Link>
      }
    >
      {error ? (
        <p role="alert" className="p-5 text-sm text-red-500">
          {error}
        </p>
      ) : !visits || visits.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">{visits ? emptyText : '불러오는 중…'}</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {visits.map((visit) => (
            <li key={visit.id}>
              <Link to={visit.to} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-950">{visit.name}</span>
                  <span className="block truncate text-slate-500">{visit.detail}</span>
                </span>
                <span className="flex-none text-slate-500 tabular-nums">
                  {visit.date ? <DueDate date={visit.date} /> : '날짜 미정'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const LIST_SIZE = 5;

export default VisitLists;
