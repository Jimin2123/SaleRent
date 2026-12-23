import { Link, useNavigate } from 'react-router';

import { dateOnly } from '@/api/assets';
import type { ServiceRequestList } from '@/api/serviceRequests';
import ServiceRequestStatusBadge from '@/components/service-requests/ServiceRequestStatusBadge';
import DueDate from '@/components/ui/DueDate';
import EmptyRow from '@/components/ui/EmptyRow';

interface ServiceRequestsTableProps {
  // null이면 불러오는 중
  list: ServiceRequestList | null;
  emptyText: string;
}

function ServiceRequestsTable({ list, emptyText }: ServiceRequestsTableProps) {
  const navigate = useNavigate();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
          <tr>
            <th className="px-4 py-3">증상</th>
            <th className="px-4 py-3">거래처</th>
            <th className="px-4 py-3">장비</th>
            <th className="px-4 py-3">담당</th>
            <th className="px-4 py-3">방문 예정</th>
            <th className="px-4 py-3">접수일</th>
            <th className="px-4 py-3">상태</th>
          </tr>
        </thead>
        <tbody>
          {!list ? (
            <EmptyRow colSpan={7} text="불러오는 중…" />
          ) : list.items.length === 0 ? (
            <EmptyRow colSpan={7} text={emptyText} />
          ) : (
            list.items.map((request) => (
              // 행 어디를 눌러도 상세로 간다. 키보드는 증상 링크로 들어간다
              <tr
                key={request.id}
                onClick={() => navigate(`/service-requests/${request.id}`)}
                className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
              >
                <td className="max-w-80 truncate px-4 py-3 font-medium">
                  <Link
                    to={`/service-requests/${request.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hover:underline"
                  >
                    {request.symptom}
                  </Link>
                </td>
                <td className="px-4 py-3">{request.partner.name}</td>
                <td className="px-4 py-3 whitespace-nowrap">{request.rentalItem?.asset.assetNo ?? '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {request.assigneeMember?.user.name ?? <span className="text-slate-500">미정</span>}
                </td>
                <td className="px-4 py-3">
                  <DueDate date={dateOnly(request.visitDueOn)} active={request.closedAt === null} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                  {new Date(request.createdAt).toLocaleDateString('ko-KR')}
                </td>
                <td className="px-4 py-3">
                  <ServiceRequestStatusBadge status={request.status} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default ServiceRequestsTable;
