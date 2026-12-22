import { useState } from 'react';
import { useParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { PAYMENT_METHOD_LABEL } from '@/api/partners';
import { ALLOWANCE_METHOD_LABEL, contractMonths, isOut, type RentalContractItem } from '@/api/rentalContracts';
import ReasonForm from '@/components/assets/ReasonForm';
import PageHeader from '@/components/layout/PageHeader';
import ContractItemsTable from '@/components/rental-contracts/ContractItemsTable';
import MoveItemsForm from '@/components/rental-contracts/MoveItemsForm';
import RentalContractStatusBadge from '@/components/rental-contracts/RentalContractStatusBadge';
import ReplaceItemForm from '@/components/rental-contracts/ReplaceItemForm';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import InfoList from '@/components/ui/InfoList';
import useCurrentMember from '@/hooks/useCurrentMember';
import useRentalContract from '@/hooks/useRentalContract';
import { formatWon } from '@/utils/format';

// 제목 아래에 열려 있는 입력 창. 한 번에 하나만 연다
type Panel =
  | { type: 'cancel' }
  | { type: 'dispatch' }
  | { type: 'return' }
  | { type: 'replace'; item: RentalContractItem }
  | { type: 'cancelDispatch'; item: RentalContractItem };

// 계약 상세: 조건과 장비별 요금, 장비 출고·반납·교체. 계약 수정·취소는 작성 중일 때만, 출고 취소는 매니저 이상만
function RentalContractDetailPage() {
  const { id } = useParams();
  const { contract, error, reload } = useRentalContract(id);
  const { isManager } = useCurrentMember();
  const [panel, setPanel] = useState<Panel | null>(null);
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
  // 반납한 장비의 임대료는 더 받지 않는다 (목록과 같은 기준)
  const monthlyFeeTotal = contract.items
    .filter((item) => !item.returnedAt)
    .reduce((sum, item) => sum + item.monthlyFee, 0);

  const canDispatch = isDraft || contract.status === 'ACTIVE';
  const waiting = canDispatch ? contract.items.filter((item) => !item.dispatchedAt) : [];
  const out = contract.items.filter(isOut);

  const close = () => setPanel(null);
  const done = () => {
    close();
    reload();
  };

  const cancel = async () => {
    setCancelError('');
    setCanceling(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/cancel`);
      done();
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
                <Button variant="outline" onClick={() => setPanel({ type: 'cancel' })}>
                  계약 취소
                </Button>
                <ButtonLink to={`/rental-contracts/${contract.id}/edit`} variant="outline">
                  수정
                </ButtonLink>
              </>
            )}
            {out.length > 0 && (
              <Button variant="outline" onClick={() => setPanel({ type: 'return' })}>
                반납
              </Button>
            )}
            {waiting.length > 0 && <Button onClick={() => setPanel({ type: 'dispatch' })}>출고</Button>}
          </>
        }
      />

      {panel?.type === 'dispatch' && (
        <MoveItemsForm
          key="dispatch"
          contractId={contract.id}
          kind="start"
          items={waiting}
          onDone={done}
          onCancel={close}
        />
      )}
      {panel?.type === 'return' && (
        <MoveItemsForm key="return" contractId={contract.id} kind="end" items={out} onDone={done} onCancel={close} />
      )}
      {panel?.type === 'replace' && (
        <ReplaceItemForm
          key={panel.item.id}
          contractId={contract.id}
          item={panel.item}
          onDone={done}
          onCancel={close}
        />
      )}
      {panel?.type === 'cancelDispatch' && (
        <ReasonForm
          key={panel.item.id}
          title={`${panel.item.asset.assetNo} 출고를 취소하고 출고 전으로 되돌려요`}
          confirmLabel="출고 취소"
          placeholder="사유 (선택, 예: 다른 장비를 잘못 고름)"
          maxLength={200}
          onCancel={close}
          onSubmit={async (reason) => {
            await api.post(`/rental-contracts/${contract.id}/items/${panel.item.id}/cancel-dispatch`, { reason });
            done();
          }}
        />
      )}
      {/* 취소는 되돌릴 수 없어서 한 번 더 묻는다 */}
      {isDraft && panel?.type === 'cancel' && (
        <div className="space-y-2 rounded-lg bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-950">이 계약을 취소할까요? 취소하면 되돌릴 수 없어요</p>
            <div className="flex gap-2">
              <Button disabled={canceling} onClick={() => void cancel()}>
                취소하기
              </Button>
              <Button variant="outline" onClick={close}>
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

      <ContractItemsTable
        items={contract.items}
        onReplace={contract.status === 'ACTIVE' ? (item) => setPanel({ type: 'replace', item }) : undefined}
        onCancelDispatch={isManager ? (item) => setPanel({ type: 'cancelDispatch', item }) : undefined}
      />
    </div>
  );
}

export default RentalContractDetailPage;
