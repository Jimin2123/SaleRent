import { Link } from 'react-router';

import type { ReceivableList } from '@/api/payments';
import PartnerSearchForm from '@/components/payments/PartnerSearchForm';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';
import useListParams from '@/hooks/useListParams';
import { formatWon } from '@/utils/format';

// 거래처별 미수. 결제 기한이 오래된 거래처부터 보인다
function ReceivablesPanel() {
  const { params, q, page, update } = useListParams();
  const status = params.get('status') ?? '';
  const { data: list, error } = useFetch<ReceivableList>(
    '/receivables',
    { status, q, page, size: PAGE_SIZE },
    '미수 목록을 불러오지 못했습니다',
  );

  return (
    <>
      <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-fit">
        <select
          aria-label="결제 기한"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 미수</option>
          <option value="OVERDUE">기한 지난 거래처</option>
        </select>
        <PartnerSearchForm label="미수 검색" q={q} onSearch={(next) => update({ q: next })} />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        <Card flush>
          {list && list.unpaidAmount > 0 && (
            <p className="border-b border-slate-200 px-4 py-4 text-right text-sm text-slate-500">
              받을 돈 <span className="font-bold text-slate-950">{formatWon(list.unpaidAmount)}</span> · 기한 지남{' '}
              <span className="font-bold text-red-600">{formatWon(list.overdueAmount)}</span>
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
                <tr>
                  <th className="px-4 py-3">거래처</th>
                  <th className="px-4 py-3 text-right">청구서</th>
                  <th className="px-4 py-3 text-right">판매</th>
                  <th className="px-4 py-3 text-right">AS</th>
                  <th className="px-4 py-3">가장 오래된 기한</th>
                  <th className="px-4 py-3 text-right">기한 지난 금액</th>
                  <th className="px-4 py-3 text-right">받을 돈</th>
                  <th className="px-4 py-3 text-right">쓰지 않은 돈</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">관리</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {!list || list.items.length === 0 ? (
                  <EmptyRow
                    colSpan={9}
                    text={!list ? '불러오는 중…' : q || status ? '조건에 맞는 거래처가 없습니다' : '받을 돈이 없습니다'}
                  />
                ) : (
                  list.items.map((item) => (
                    <tr key={item.partner.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                      <td className="px-4 py-3 font-medium">{item.partner.name}</td>
                      <td className="px-4 py-3 text-right">{item.invoiceCount > 0 ? `${item.invoiceCount}건` : '—'}</td>
                      <td className="px-4 py-3 text-right">{item.saleCount > 0 ? `${item.saleCount}건` : '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {item.serviceRequestCount > 0 ? `${item.serviceRequestCount}건` : '—'}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{item.oldestDueDate.slice(0, 10)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {item.overdueAmount > 0 ? (
                          <span className="font-medium text-red-600">{formatWon(item.overdueAmount)}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">{formatWon(item.unpaidAmount)}</td>
                      <td className="px-4 py-3 text-right text-slate-500 tabular-nums">
                        {item.unusedAmount > 0 ? formatWon(item.unusedAmount) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          to={`/payments/new?partnerId=${item.partner.id}`}
                          aria-label={`${item.partner.name} 입금 기록`}
                          className="text-sm font-medium text-slate-500 hover:text-indigo-600"
                        >
                          입금 기록
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {list && (
        <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={(p) => update({ page: String(p) })} />
      )}
    </>
  );
}

const PAGE_SIZE = 50;

export default ReceivablesPanel;
