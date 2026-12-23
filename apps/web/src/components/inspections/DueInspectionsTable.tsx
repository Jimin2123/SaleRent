import { Fragment, useState } from 'react';
import { Link } from 'react-router';

import { dateOnly } from '@/api/assets';
import {
  inspectionCycleLabel,
  type DueInspection,
  type DueInspectionList,
  type InspectionRecord,
} from '@/api/inspections';
import InspectionForm from '@/components/inspections/InspectionForm';
import DueDate from '@/components/ui/DueDate';
import EmptyRow from '@/components/ui/EmptyRow';
import TextButton from '@/components/ui/TextButton';

interface DueInspectionsTableProps {
  // null이면 불러오는 중
  list: DueInspectionList | null;
  emptyText: string;
  onRecorded: (due: DueInspection, record: InspectionRecord) => void;
}

// 점검하러 갈 계약. "점검 기록"을 누르면 그 줄 아래에 입력 칸이 열린다
function DueInspectionsTable({ list, emptyText, onRecorded }: DueInspectionsTableProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
          <tr>
            <th className="px-4 py-3">다음 점검</th>
            <th className="px-4 py-3">거래처</th>
            <th className="px-4 py-3">계약</th>
            <th className="px-4 py-3">장비</th>
            <th className="px-4 py-3">담당</th>
            <th className="px-4 py-3">주기</th>
            <th className="px-4 py-3">지난 점검</th>
            <th className="px-4 py-3">
              <span className="sr-only">할 일</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {!list ? (
            <EmptyRow colSpan={8} text="불러오는 중…" />
          ) : list.items.length === 0 ? (
            <EmptyRow colSpan={8} text={emptyText} />
          ) : (
            list.items.map((due) => (
              <Fragment key={due.id}>
                <tr className="border-b border-slate-100 text-slate-950 last:border-0">
                  <td className="px-4 py-3">
                    <DueDate date={dateOnly(due.nextInspectionOn)} />
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/partners/${due.partner.id}`} className="hover:underline">
                      {due.partner.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Link to={`/rental-contracts/${due.id}`} className="hover:underline">
                      {due.contractNo}
                    </Link>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{due.itemCount}대</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {due.partner.managerMember?.user.name ?? <span className="text-slate-500">미정</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {inspectionCycleLabel(due.inspectionMonths, due.inspectionDay)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                    {dateOnly(due.lastInspectedOn) ?? '없음'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-4 whitespace-nowrap">
                      <TextButton
                        aria-expanded={openId === due.id}
                        onClick={() => setOpenId(openId === due.id ? null : due.id)}
                      >
                        점검 기록
                      </TextButton>
                      <Link
                        to={`/service-requests/new?partnerId=${due.partner.id}`}
                        className="font-medium text-slate-500 hover:text-indigo-600"
                      >
                        AS 접수
                      </Link>
                    </div>
                  </td>
                </tr>
                {openId === due.id && (
                  <tr className="border-b border-slate-100 bg-slate-50 last:border-0">
                    <td colSpan={8} className="px-4 py-4">
                      <InspectionForm
                        contractId={due.id}
                        onDone={(record) => {
                          setOpenId(null);
                          onRecorded(due, record);
                        }}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default DueInspectionsTable;
