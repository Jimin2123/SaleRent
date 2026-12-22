import { Link } from 'react-router';

import { dateOnly } from '@/api/assets';
import {
  counterName,
  counterText,
  lineCounters,
  usage,
  type CounterDrafts,
  type MeterReadingLine,
  type MeterReadingList,
} from '@/api/meterReadings';
import TextField from '@/components/form/TextField';
import EmptyRow from '@/components/ui/EmptyRow';
import TextButton from '@/components/ui/TextButton';

interface MeterReadingsTableProps {
  // null이면 불러오는 중
  list: MeterReadingList | null;
  emptyText: string;
  drafts: CounterDrafts;
  // 칸 이름별 오류
  errors: Record<string, string>;
  onDraft: (name: string, value: string) => void;
  onRemove: (line: MeterReadingLine) => void;
}

// 장비마다 검침하는 색 수만큼 줄이 있다 (흑백, 컬러)
function MeterReadingsTable({ list, emptyText, drafts, errors, onDraft, onRemove }: MeterReadingsTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
          <tr>
            <th className="px-4 py-3">거래처</th>
            <th className="px-4 py-3">장비</th>
            <th className="px-4 py-3">구분</th>
            <th className="px-4 py-3 text-right">지난 카운터</th>
            <th className="px-4 py-3">이번 카운터</th>
            <th className="px-4 py-3 text-right">사용 매수</th>
            <th className="px-4 py-3">검침</th>
          </tr>
        </thead>
        {!list || list.items.length === 0 ? (
          <tbody>
            <EmptyRow colSpan={7} text={list ? emptyText : '불러오는 중…'} />
          </tbody>
        ) : (
          list.items.map((line) => {
            const counters = lineCounters(line);
            return (
              <tbody key={line.itemId} className="border-b border-slate-100 text-slate-950 last:border-0">
                {counters.map(({ color, label }, i) => {
                  const name = counterName(line.itemId, color);
                  const used = usage(line, color, drafts);
                  return (
                    <tr key={color} className="align-top">
                      {i === 0 && (
                        <>
                          <td rowSpan={counters.length} className="px-4 py-4">
                            <p className="font-medium">{line.partner.name}</p>
                            <Link
                              to={`/rental-contracts/${line.contract.id}`}
                              className="text-slate-500 hover:underline"
                            >
                              {line.contract.contractNo}
                            </Link>
                          </td>
                          <td rowSpan={counters.length} className="px-4 py-4">
                            <p className="font-medium">{line.asset.assetNo}</p>
                            <p className="text-slate-500">
                              {[line.asset.product.name, line.site?.name].filter(Boolean).join(' · ')}
                            </p>
                          </td>
                        </>
                      )}
                      <td className="px-4 py-4 whitespace-nowrap text-slate-500">{label}</td>
                      <td className="px-4 py-4 text-right tabular-nums">
                        {(line.previous[color] ?? 0).toLocaleString('ko-KR')}
                      </td>
                      <td className="w-52 min-w-40 px-4 py-2">
                        <TextField
                          name={name}
                          aria-label={`${line.asset.assetNo} ${label} 카운터`}
                          inputMode="numeric"
                          autoComplete="off"
                          value={counterText(line, color, drafts)}
                          onChange={(e) => onDraft(name, e.target.value)}
                          error={errors[name]}
                          className="text-right tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums">
                        {used === null ? '—' : `${used.toLocaleString('ko-KR')}장`}
                      </td>
                      {i === 0 && (
                        <td rowSpan={counters.length} className="px-4 py-4 whitespace-nowrap">
                          {line.reading ? (
                            <div className="flex items-center gap-3">
                              <span className="text-slate-500">{dateOnly(line.reading.readOn)}</span>
                              <TextButton
                                aria-label={`${line.asset.assetNo} 검침 지우기`}
                                onClick={() => onRemove(line)}
                              >
                                지우기
                              </TextButton>
                            </div>
                          ) : (
                            <span className="text-amber-700">검침 전</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            );
          })
        )}
      </table>
    </div>
  );
}

export default MeterReadingsTable;
