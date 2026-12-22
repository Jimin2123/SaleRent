import { COUNTERS } from '@/api/rentalContracts';
import type { InvoiceContract, InvoiceLine, InvoiceUsage } from '@/api/rentalInvoices';
import { formatWon } from '@/utils/format';
import { daysInMonth } from '@/utils/month';

// 계약 하나의 장비별 금액. 장비마다 검침하는 색 수만큼 줄이 있고, 검침하지 않는 장비는 한 줄이다
function InvoiceContractTable({ contract, month }: { contract: InvoiceContract; month: string }) {
  const pooledRows = COUNTERS.flatMap(({ color, label }) => {
    const usage = contract.pooled?.[color];
    return usage ? [{ label, usage }] : [];
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
          <tr>
            <th className="px-4 py-3">장비</th>
            <th className="px-4 py-3 text-right">기본 임대료</th>
            <th className="px-4 py-3">구분</th>
            <th className="px-4 py-3 text-right">카운터</th>
            <th className="px-4 py-3 text-right">사용</th>
            <th className="px-4 py-3 text-right">기본 매수</th>
            <th className="px-4 py-3 text-right">초과</th>
            <th className="px-4 py-3 text-right">초과 요금</th>
          </tr>
        </thead>
        {contract.lines.map((line) => {
          const metered = COUNTERS.filter(({ color }) => line[color]);
          const rows = metered.length > 0 ? metered : [null];
          return (
            <tbody key={line.itemId} className="border-b border-slate-100 text-slate-950">
              {rows.map((counter, i) => (
                <tr key={counter?.color ?? 'none'} className="align-top">
                  {i === 0 && (
                    <>
                      <td rowSpan={rows.length} className="px-4 py-3">
                        <LineAsset line={line} />
                      </td>
                      <td rowSpan={rows.length} className="px-4 py-3 text-right tabular-nums">
                        <p>{formatWon(line.baseAmount)}</p>
                        {line.days < daysInMonth(month) && (
                          <p className="text-slate-500">
                            {formatWon(line.monthlyFee)} 중 {line.days}일 치
                          </p>
                        )}
                      </td>
                    </>
                  )}
                  {counter ? (
                    <>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{counter.label}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-500 tabular-nums">
                        {line.segments.map((segment) => (
                          <p key={segment.from + segment.assetNo}>
                            {counterText(segment[counter.color]?.start)} → {counterText(segment[counter.color]?.end)}
                          </p>
                        ))}
                      </td>
                      {/* 합산 계약의 초과는 아래 합계 줄에서 계산한다 */}
                      <UsageCells usage={line[counter.color]!} hideExcess={contract.pooled !== null} />
                    </>
                  ) : (
                    <td colSpan={6} className="px-4 py-3 text-slate-500">
                      검침하지 않는 장비
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          );
        })}
        <tfoot className="text-slate-950">
          {pooledRows.map(({ label, usage }) => (
            <tr key={label} className="border-b border-slate-100 bg-slate-50">
              <th scope="row" colSpan={2} className="px-4 py-3 font-medium">
                계약 합산
              </th>
              <td className="px-4 py-3 text-slate-500">{label}</td>
              <td />
              <UsageCells usage={usage} />
            </tr>
          ))}
          <tr>
            <th scope="row" colSpan={7} className="px-4 py-3 text-right font-medium">
              계약 금액 (부가세 별도)
            </th>
            <td className="px-4 py-3 text-right font-bold tabular-nums">{formatWon(contract.amount)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// 교체한 장비는 언제 어떤 장비였는지 함께 보여 준다
function LineAsset({ line }: { line: InvoiceLine }) {
  return (
    <>
      <p className="font-medium">{line.assetNo}</p>
      <p className="text-slate-500">{[line.productName, line.siteName].filter(Boolean).join(' · ')}</p>
      {line.segments.length > 1 &&
        line.segments.map((segment) => (
          <p key={segment.from + segment.assetNo} className="text-slate-500">
            {segment.assetNo} {segment.from.slice(5)} ~ {segment.to.slice(5)}
          </p>
        ))}
    </>
  );
}

function UsageCells({ usage, hideExcess = false }: { usage: InvoiceUsage; hideExcess?: boolean }) {
  return (
    <>
      <td className="px-4 py-3 text-right tabular-nums">
        {usage.used === null ? <span className="text-amber-700">검침 빠짐</span> : sheets(usage.used)}
      </td>
      <td className="px-4 py-3 text-right text-slate-500 tabular-nums">{sheets(usage.included)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{hideExcess ? '' : sheets(usage.excess)}</td>
      <td className="px-4 py-3 text-right tabular-nums">
        {!hideExcess && (
          <>
            <p>{formatWon(usage.amount)}</p>
            {usage.excess > 0 && <p className="text-slate-500">장당 {formatWon(usage.unitFee)}</p>}
          </>
        )}
      </td>
    </>
  );
}

function sheets(count: number) {
  return `${count.toLocaleString('ko-KR')}장`;
}

function counterText(value: number | null | undefined) {
  return value == null ? '?' : value.toLocaleString('ko-KR');
}

export default InvoiceContractTable;
