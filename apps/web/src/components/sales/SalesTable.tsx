import { Link, useNavigate } from 'react-router';

import { unpaidAmount, type SaleList } from '@/api/sales';
import SaleStatusBadge from '@/components/sales/SaleStatusBadge';
import EmptyRow from '@/components/ui/EmptyRow';
import { formatWon } from '@/utils/format';

interface SalesTableProps {
  // null이면 불러오는 중
  list: SaleList | null;
  emptyText: string;
}

function SalesTable({ list, emptyText }: SalesTableProps) {
  const navigate = useNavigate();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
          <tr>
            <th className="px-4 py-3">판매번호</th>
            <th className="px-4 py-3">판매일</th>
            <th className="px-4 py-3">거래처</th>
            <th className="px-4 py-3">품목</th>
            <th className="px-4 py-3 text-right">합계</th>
            <th className="px-4 py-3 text-right">받을 돈</th>
            <th className="px-4 py-3">상태</th>
          </tr>
        </thead>
        <tbody>
          {!list || list.items.length === 0 ? (
            <EmptyRow colSpan={7} text={list ? emptyText : '불러오는 중…'} />
          ) : (
            list.items.map((sale) => (
              // 행 어디를 눌러도 상세로 간다. 키보드는 판매번호 링크로 들어간다
              <tr
                key={sale.id}
                onClick={() => navigate(`/sales/${sale.id}`)}
                className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
              >
                <td className="px-4 py-3 font-medium whitespace-nowrap">
                  <Link to={`/sales/${sale.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                    {sale.saleNo}
                  </Link>
                </td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">{sale.soldOn.slice(0, 10)}</td>
                <td className="px-4 py-3">
                  {sale.partner?.name ?? <span className="text-slate-500">거래처 없음</span>}
                </td>
                <td className="max-w-80 truncate px-4 py-3">
                  {sale.firstItemName}
                  {sale.itemCount > 1 && ` 외 ${sale.itemCount - 1}건`}
                </td>
                <td className="px-4 py-3 text-right font-medium tabular-nums">{formatWon(sale.totalAmount)}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {unpaidAmount(sale) > 0 ? formatWon(unpaidAmount(sale)) : '—'}
                </td>
                <td className="px-4 py-3">
                  <SaleStatusBadge status={sale.status} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default SalesTable;
