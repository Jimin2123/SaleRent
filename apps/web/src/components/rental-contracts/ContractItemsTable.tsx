import { Link } from 'react-router';

import { productLabel } from '@/api/products';
import { isBilled, isOut, openItems, type RentalContractItem } from '@/api/rentalContracts';
import AssetStatusBadge from '@/components/assets/AssetStatusBadge';
import MoveRecord from '@/components/rental-contracts/MoveRecord';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import { feeText, formatWon } from '@/utils/format';

interface ContractItemsTableProps {
  items: RentalContractItem[];
  // 교체와 회수는 AS에서 한다. 진행 중인 계약이면 거래처 id를 줘서 AS로 가는 링크를 보여 준다
  servicePartnerId?: string;
  // 없으면 출고 취소를 보여 주지 않는다
  onCancelDispatch?: (item: RentalContractItem) => void;
}

// 계약 장비 표. 장비마다 요금과 출고·반납 기록을 보여 준다. 반납하거나 해지한 장비도 기록으로 남는다
function ContractItemsTable({ items, servicePartnerId, onCancelDispatch }: ContractItemsTableProps) {
  return (
    <Card title={`장비 ${items.filter(isBilled).length}대`} flush>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-3">관리번호</th>
              <th className="px-4 py-3">설치 장소</th>
              <th className="px-4 py-3 text-right">기본 임대료</th>
              <th className="px-4 py-3 text-right">흑백 기본 / 초과</th>
              <th className="px-4 py-3 text-right">컬러 기본 / 초과</th>
              <th className="px-4 py-3">출고</th>
              <th className="px-4 py-3">반납</th>
              <th className="px-4 py-3">상태</th>
              <th className="px-4 py-3">
                <span className="sr-only">작업</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                <td className="px-4 py-3 font-medium">
                  <Link to={`/assets/${item.asset.id}`} className="hover:underline">
                    {item.asset.assetNo}
                  </Link>
                  <p className="text-xs font-normal text-slate-500">{productLabel(item.asset.product)}</p>
                </td>
                <td className="px-4 py-3 text-slate-500">{item.site?.name ?? '거래처 주소'}</td>
                <td className="px-4 py-3 text-right">{formatWon(item.monthlyFee)}</td>
                <td className="px-4 py-3 text-right">{feeText(item.monoIncluded, item.monoUnitFee)}</td>
                <td className="px-4 py-3 text-right">{feeText(item.colorIncluded, item.colorUnitFee)}</td>
                <td className="px-4 py-3">
                  <MoveRecord item={item} kind="start" />
                </td>
                <td className="px-4 py-3">
                  <MoveRecord item={item} kind="end" />
                </td>
                <td className="px-4 py-3">
                  {/* 계약에서 빠진 장비의 지금 상태는 이 계약과 상관없다 */}
                  {isBilled(item) ? (
                    <AssetStatusBadge status={item.asset.status} />
                  ) : (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                      {item.carriedOut ? '재계약으로 넘김' : item.terminatedAt ? '해지함' : '반납함'}
                    </span>
                  )}
                  {(item.carryOver || item.carriedIn) && (
                    <p className="mt-1 text-xs text-slate-500">이전 계약에서 이어 써요</p>
                  )}
                </td>
                <td className="space-x-3 px-4 py-3 text-right">
                  {servicePartnerId && isOut(item) && (
                    <Link
                      to={`/service-requests/new?partnerId=${servicePartnerId}&rentalItemId=${item.id}`}
                      className="font-medium text-slate-500 hover:text-indigo-600"
                    >
                      AS 접수
                    </Link>
                  )}
                  {/* 회수하고 대신할 장비를 아직 보내지 않은 줄. 해지했거나 이미 다른 장비가 대신했으면 없다 */}
                  {servicePartnerId && item.returnedAt && openItems(items).includes(item) && (
                    <Link
                      to={`/service-requests?status=ALL&q=${encodeURIComponent(item.asset.assetNo)}`}
                      className="font-medium text-slate-500 hover:text-indigo-600"
                    >
                      AS 보기
                    </Link>
                  )}
                  {/* 교체로 나갔거나 이전 계약에서 넘어온 장비는 출고를 취소할 수 없다 */}
                  {isOut(item) && !item.replacesId && !item.carriedIn && onCancelDispatch && (
                    <TextButton onClick={() => onCancelDispatch(item)}>출고 취소</TextButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default ContractItemsTable;
