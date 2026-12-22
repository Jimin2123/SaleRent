import { Link, useNavigate } from 'react-router';

import { dateOnly } from '@/api/assets';
import type { RentalContractList } from '@/api/rentalContracts';
import RentalContractStatusBadge from '@/components/rental-contracts/RentalContractStatusBadge';
import EmptyRow from '@/components/ui/EmptyRow';
import { formatWon } from '@/utils/format';

interface RentalContractsTableProps {
  // null이면 불러오는 중
  list: RentalContractList | null;
  emptyText: string;
}

function RentalContractsTable({ list, emptyText }: RentalContractsTableProps) {
  const navigate = useNavigate();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
          <tr>
            <th className="px-4 py-3">계약번호</th>
            <th className="px-4 py-3">거래처</th>
            <th className="px-4 py-3">기간</th>
            <th className="px-4 py-3 text-right">장비</th>
            <th className="px-4 py-3 text-right">기본 임대료</th>
            <th className="px-4 py-3">상태</th>
          </tr>
        </thead>
        <tbody>
          {!list ? (
            <EmptyRow colSpan={6} text="불러오는 중…" />
          ) : list.items.length === 0 ? (
            <EmptyRow colSpan={6} text={emptyText} />
          ) : (
            list.items.map((c) => (
              // 행 어디를 눌러도 상세로 간다. 키보드는 계약번호 링크로 들어간다
              <tr
                key={c.id}
                onClick={() => navigate(`/rental-contracts/${c.id}`)}
                className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
              >
                <td className="px-4 py-3 font-medium">
                  <Link
                    to={`/rental-contracts/${c.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hover:underline"
                  >
                    {c.contractNo}
                  </Link>
                </td>
                <td className="px-4 py-3">{c.partner.name}</td>
                <td className="px-4 py-3 text-slate-500">
                  {dateOnly(c.startDate)} ~ {dateOnly(c.endDate)}
                </td>
                <td className="px-4 py-3 text-right">{c.itemCount}대</td>
                <td className="px-4 py-3 text-right">{formatWon(c.monthlyFeeTotal)}</td>
                <td className="px-4 py-3">
                  <RentalContractStatusBadge contract={c} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default RentalContractsTable;
