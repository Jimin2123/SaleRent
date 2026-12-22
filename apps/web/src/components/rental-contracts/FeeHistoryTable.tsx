import type { RentalContractItem } from '@/api/rentalContracts';
import Card from '@/components/ui/Card';
import { feeText, formatWon } from '@/utils/format';

// 요금을 바꾼 적이 있는 장비의 모든 요금. 바꾼 적이 없으면 보이지 않는다
function FeeHistoryTable({ items }: { items: RentalContractItem[] }) {
  const rows = items
    .filter((item) => item.fees.length > 1)
    .flatMap((item) => item.fees.map((fee) => ({ ...fee, item })));
  if (rows.length === 0) return null;

  return (
    <Card title="요금 이력" flush>
      <div className="overflow-x-auto">
        <table aria-label="요금 이력" className="w-full text-left text-sm whitespace-nowrap">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-3">관리번호</th>
              <th className="px-4 py-3">적용 시작 월</th>
              <th className="px-4 py-3 text-right">기본 임대료</th>
              <th className="px-4 py-3 text-right">흑백 기본 / 초과</th>
              <th className="px-4 py-3 text-right">컬러 기본 / 초과</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, ...fee }) => (
              <tr
                key={`${item.id}-${fee.effectiveMonth}`}
                className="border-b border-slate-100 text-slate-950 last:border-0"
              >
                <td className="px-4 py-3 font-medium">{item.asset.assetNo}</td>
                <td className="px-4 py-3">{fee.effectiveMonth?.slice(0, 7) ?? '처음'}</td>
                <td className="px-4 py-3 text-right">{formatWon(fee.monthlyFee)}</td>
                <td className="px-4 py-3 text-right">{feeText(fee.monoIncluded, fee.monoUnitFee)}</td>
                <td className="px-4 py-3 text-right">{feeText(fee.colorIncluded, fee.colorUnitFee)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default FeeHistoryTable;
