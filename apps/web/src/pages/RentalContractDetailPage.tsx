import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { PAYMENT_METHOD_LABEL } from '@/api/partners';
import { productLabel } from '@/api/products';
import { ALLOWANCE_METHOD_LABEL, contractMonths } from '@/api/rentalContracts';
import AssetStatusBadge from '@/components/assets/AssetStatusBadge';
import PageHeader from '@/components/layout/PageHeader';
import RentalContractStatusBadge from '@/components/rental-contracts/RentalContractStatusBadge';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import InfoList from '@/components/ui/InfoList';
import useRentalContract from '@/hooks/useRentalContract';
import { formatWon } from '@/utils/format';

// 계약 상세: 조건과 장비별 요금. 작성 중일 때만 수정·취소할 수 있다
function RentalContractDetailPage() {
  const { id } = useParams();
  const { contract, error, reload } = useRentalContract(id);
  // 취소는 되돌릴 수 없어서 한 번 더 묻는다
  const [confirming, setConfirming] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!contract) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  const isDraft = contract.status === 'DRAFT';
  const startDate = contract.startDate.slice(0, 10);
  const endDate = contract.endDate.slice(0, 10);
  const months = contractMonths(startDate, endDate);
  const monthlyFeeTotal = contract.items.reduce((sum, item) => sum + item.monthlyFee, 0);

  const cancel = async () => {
    setCancelError('');
    setCanceling(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/cancel`);
      setConfirming(false);
      reload();
    } catch (err) {
      setCancelError(apiErrorMessage(err, '취소하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setCanceling(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={contract.contractNo}
        description={contract.partner.name}
        actions={
          <>
            <span className="flex items-center">
              <RentalContractStatusBadge contract={contract} />
            </span>
            {isDraft && (
              <>
                <Button variant="outline" onClick={() => setConfirming(true)}>
                  계약 취소
                </Button>
                <ButtonLink to={`/rental-contracts/${contract.id}/edit`} variant="outline">
                  수정
                </ButtonLink>
              </>
            )}
          </>
        }
      />

      {isDraft && confirming && (
        <div className="space-y-2 rounded-lg bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-950">이 계약을 취소할까요? 취소하면 되돌릴 수 없어요</p>
            <div className="flex gap-2">
              <Button disabled={canceling} onClick={() => void cancel()}>
                취소하기
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                닫기
              </Button>
            </div>
          </div>
          {cancelError && (
            <p role="alert" className="text-sm text-red-500">
              {cancelError}
            </p>
          )}
        </div>
      )}

      <Card title="계약 정보">
        <InfoList
          items={[
            ['계약 기간', `${startDate} ~ ${endDate}${months ? ` (${months}개월)` : ''}`],
            ['기본 임대료 합계 (부가세 별도)', formatWon(monthlyFeeTotal)],
            ['결제 수단', contract.paymentMethod && PAYMENT_METHOD_LABEL[contract.paymentMethod]],
            ['결제일', contract.paymentDay && `매월 ${contract.paymentDay}일`],
            ['기본 매수 계산', ALLOWANCE_METHOD_LABEL[contract.allowanceMethod]],
            ['보증금', contract.deposit && formatWon(contract.deposit)],
            ['등록일', new Date(contract.createdAt).toLocaleDateString('ko-KR')],
            ['메모', contract.memo],
          ]}
        />
      </Card>

      <Card title={`장비 ${contract.items.length}대`} flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">관리번호</th>
                <th className="px-4 py-3">품목</th>
                <th className="px-4 py-3">설치 장소</th>
                <th className="px-4 py-3 text-right">기본 임대료</th>
                <th className="px-4 py-3 text-right">흑백 기본 / 초과</th>
                <th className="px-4 py-3 text-right">컬러 기본 / 초과</th>
                <th className="px-4 py-3">장비 상태</th>
              </tr>
            </thead>
            <tbody>
              {contract.items.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/assets/${item.asset.id}`} className="hover:underline">
                      {item.asset.assetNo}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{productLabel(item.asset.product)}</td>
                  <td className="px-4 py-3 text-slate-500">{item.site?.name ?? '거래처 주소'}</td>
                  <td className="px-4 py-3 text-right">{formatWon(item.monthlyFee)}</td>
                  <td className="px-4 py-3 text-right">{counterText(item.monoIncluded, item.monoUnitFee)}</td>
                  <td className="px-4 py-3 text-right">{counterText(item.colorIncluded, item.colorUnitFee)}</td>
                  <td className="px-4 py-3">
                    <AssetStatusBadge status={item.asset.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// 예: 3,000장 / 10원. 검침하지 않는 카운터는 —
function counterText(included: number | null, unitFee: number | null) {
  if (included === null || unitFee === null) return '—';
  return `${included.toLocaleString('ko-KR')}장 / ${formatWon(unitFee)}`;
}

export default RentalContractDetailPage;
