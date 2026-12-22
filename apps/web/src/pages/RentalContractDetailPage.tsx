import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { inspectionCycleLabel } from '@/api/inspections';
import { PAYMENT_METHOD_LABEL } from '@/api/partners';
import {
  ALLOWANCE_METHOD_LABEL,
  contractMonths,
  isBilled,
  isOut,
  openItems,
  PRORATION_METHOD_LABEL,
  type RentalContractDetail,
  type RentalContractItem,
} from '@/api/rentalContracts';
import ReasonForm from '@/components/assets/ReasonForm';
import ContractInspections from '@/components/inspections/ContractInspections';
import PageHeader from '@/components/layout/PageHeader';
import ChangeFeesForm from '@/components/rental-contracts/ChangeFeesForm';
import ChangeInspectionForm from '@/components/rental-contracts/ChangeInspectionForm';
import ChangeProrationForm from '@/components/rental-contracts/ChangeProrationForm';
import ContractItemsTable from '@/components/rental-contracts/ContractItemsTable';
import ExtendContractForm from '@/components/rental-contracts/ExtendContractForm';
import FeeHistoryTable from '@/components/rental-contracts/FeeHistoryTable';
import MoveItemsForm from '@/components/rental-contracts/MoveItemsForm';
import RentalContractStatusBadge from '@/components/rental-contracts/RentalContractStatusBadge';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import InfoList from '@/components/ui/InfoList';
import TextButton from '@/components/ui/TextButton';
import useCurrentMember from '@/hooks/useCurrentMember';
import useRentalContract from '@/hooks/useRentalContract';
import { formatWon } from '@/utils/format';

// 제목 아래에 열려 있는 입력 창. 한 번에 하나만 연다
type Panel =
  | { type: 'cancel' }
  | { type: 'dispatch' }
  | { type: 'terminate' }
  | { type: 'extend' }
  | { type: 'fees' }
  | { type: 'proration' }
  | { type: 'inspection' }
  | { type: 'cancelDispatch'; item: RentalContractItem };

// 계약 상세: 조건과 장비별 요금, 장비 출고, 해지·연장·재계약·요금 변경
// 계약 수정·취소는 작성 중일 때만, 출고 취소·해지·연장·요금·계산 방식·점검 주기 변경은 매니저 이상만
function ContractDetail({ id }: { id: string | undefined }) {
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
  const monthlyFeeTotal = contract.items.filter(isBilled).reduce((sum, item) => sum + item.monthlyFee, 0);

  const isActive = contract.status === 'ACTIVE';
  const canDispatch = isDraft || isActive;
  const waiting = canDispatch ? contract.items.filter((item) => !item.dispatchedAt && !item.terminatedAt) : [];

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
            {isActive && isManager && (
              <>
                <Button variant="outline" onClick={() => setPanel({ type: 'fees' })}>
                  요금 변경
                </Button>
                <Button variant="outline" onClick={() => setPanel({ type: 'extend' })}>
                  연장
                </Button>
              </>
            )}
            {(isActive || contract.status === 'ENDED') && !contract.renewedTo && (
              <ButtonLink to={`/rental-contracts/new?from=${contract.id}`} variant="outline">
                재계약
              </ButtonLink>
            )}
            {isActive && isManager && (
              <Button variant="outline" onClick={() => setPanel({ type: 'terminate' })}>
                해지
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
      {panel?.type === 'terminate' && (
        <MoveItemsForm
          key="terminate"
          contractId={contract.id}
          kind="end"
          items={openItems(contract.items)}
          onDone={done}
          onCancel={close}
        />
      )}
      {panel?.type === 'extend' && <ExtendContractForm contract={contract} onDone={done} onCancel={close} />}
      {panel?.type === 'fees' && <ChangeFeesForm contract={contract} onDone={done} onCancel={close} />}
      {panel?.type === 'proration' && <ChangeProrationForm contract={contract} onDone={done} onCancel={close} />}
      {panel?.type === 'inspection' && <ChangeInspectionForm contract={contract} onDone={done} onCancel={close} />}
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
            [
              '달 중간에 시작하거나 끝난 장비',
              <span key="proration" className="flex items-center gap-3">
                {PRORATION_METHOD_LABEL[contract.prorationMethod]}
                {isActive && isManager && (
                  <TextButton aria-label="계산 방식 변경" onClick={() => setPanel({ type: 'proration' })}>
                    변경
                  </TextButton>
                )}
              </span>,
            ],
            [
              '정기점검',
              <span key="inspection" className="flex items-center gap-3">
                {inspectionCycleLabel(contract.inspectionMonths, contract.inspectionDay)}
                {isActive && isManager && (
                  <TextButton aria-label="점검 주기 변경" onClick={() => setPanel({ type: 'inspection' })}>
                    변경
                  </TextButton>
                )}
              </span>,
            ],
            ['보증금', contract.deposit && formatWon(contract.deposit)],
            ['등록일', new Date(contract.createdAt).toLocaleDateString('ko-KR')],
            ['메모', contract.memo],
            ...(contract.renewedFrom ? [['이전 계약', contractLink(contract.renewedFrom)] as [string, ReactNode]] : []),
            ...(contract.renewedTo ? [['재계약', contractLink(contract.renewedTo)] as [string, ReactNode]] : []),
            ...endInfo(contract),
          ]}
        />
      </Card>

      <ContractItemsTable
        items={contract.items}
        servicePartnerId={isActive ? contract.partner.id : undefined}
        onCancelDispatch={isManager ? (item) => setPanel({ type: 'cancelDispatch', item }) : undefined}
      />
      <FeeHistoryTable items={contract.items} />
      {/* 출고한 적이 있는 계약만. 주기나 나가 있는 장비가 바뀌면 다음 점검일을 다시 불러온다 */}
      {contract.items.some((item) => item.dispatchedAt) && (
        <ContractInspections
          key={`${contract.inspectionMonths} ${contract.inspectionDay} ${contract.items.filter(isOut).length}`}
          contractId={contract.id}
        />
      )}
    </div>
  );
}

function contractLink(linked: { id: string; contractNo: string }) {
  return (
    <Link to={`/rental-contracts/${linked.id}`} className="text-indigo-600 hover:underline">
      {linked.contractNo}
    </Link>
  );
}

// 종료한 날과 사유. 종료하지 않았으면 없다
function endInfo({ endedAt, endReason }: RentalContractDetail): [string, ReactNode][] {
  return endedAt ? [['종료', [endedAt.slice(0, 10), endReason].filter(Boolean).join(' · ')]] : [];
}

// 이전 계약·재계약 링크로 옮겨 가면 열어 둔 입력 창을 닫고 새로 시작한다
function RentalContractDetailPage() {
  const { id } = useParams();
  return <ContractDetail key={id} id={id} />;
}

export default RentalContractDetailPage;
