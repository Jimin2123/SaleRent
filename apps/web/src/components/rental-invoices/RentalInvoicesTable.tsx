import { Link, useNavigate } from 'react-router';

import type { RentalInvoiceList } from '@/api/rentalInvoices';
import RentalInvoiceStatusBadge from '@/components/rental-invoices/RentalInvoiceStatusBadge';
import EmptyRow from '@/components/ui/EmptyRow';
import { formatWon } from '@/utils/format';

interface RentalInvoicesTableProps {
  // null이면 불러오는 중
  list: RentalInvoiceList | null;
  month: string;
  emptyText: string;
}

function RentalInvoicesTable({ list, month, emptyText }: RentalInvoicesTableProps) {
  const navigate = useNavigate();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
          <tr>
            <th className="px-4 py-3">거래처</th>
            <th className="px-4 py-3 text-right">장비</th>
            <th className="px-4 py-3 text-right">공급가액</th>
            <th className="px-4 py-3 text-right">부가세</th>
            <th className="px-4 py-3 text-right">합계</th>
            <th className="px-4 py-3">상태</th>
          </tr>
        </thead>
        <tbody>
          {!list || list.items.length === 0 ? (
            <EmptyRow colSpan={6} text={list ? emptyText : '불러오는 중…'} />
          ) : (
            list.items.map((invoice) => {
              const { id, name } = invoice.partner;
              const to = `/rental-invoices/${id}?month=${month}`;
              return (
                // 행 어디를 눌러도 상세로 간다. 키보드는 거래처 링크로 들어간다
                <tr
                  key={id}
                  onClick={() => navigate(to)}
                  className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-medium">
                    <Link to={to} onClick={(e) => e.stopPropagation()} className="hover:underline">
                      {name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right">{invoice.deviceCount}대</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatWon(invoice.supplyAmount)}</td>
                  <td className="px-4 py-3 text-right text-slate-500 tabular-nums">{formatWon(invoice.vatAmount)}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">{formatWon(invoice.totalAmount)}</td>
                  <td className="px-4 py-3">
                    <RentalInvoiceStatusBadge status={invoice.status} missingCount={invoice.missingCount} />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default RentalInvoicesTable;
