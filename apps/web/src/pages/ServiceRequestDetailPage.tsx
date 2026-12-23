import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { dateOnly } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  EMPTY_CHARGE,
  partsLabel,
  readCharge,
  rentalItemLabel,
  SERVICE_REQUEST_STATUS_LABEL,
  unpaidCharge,
} from '@/api/serviceRequests';
import PageHeader from '@/components/layout/PageHeader';
import ServiceChargeCard from '@/components/service-requests/ServiceChargeCard';
import ServiceItemCard from '@/components/service-requests/ServiceItemCard';
import ServiceRequestStatusBadge from '@/components/service-requests/ServiceRequestStatusBadge';
import ServiceVisitForm from '@/components/service-requests/ServiceVisitForm';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import DueDate from '@/components/ui/DueDate';
import InfoList from '@/components/ui/InfoList';
import WorkRecordList from '@/components/ui/WorkRecordList';
import useServiceRequest from '@/hooks/useServiceRequest';
import { formatWon } from '@/utils/format';

// AS 상세: 접수 내용과 방문 기록, 청구금액, 고장 난 장비의 교체·회수, 진행 시작·완료·취소·다시 열기
// 끝난 접수는 고칠 수 없어 입력 칸과 수정 버튼을 보여 주지 않는다
function ServiceRequestDetailPage() {
  const { id = '' } = useParams();
  const { request, error, reload } = useServiceRequest(id);
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // 저장하지 않은 청구금액
  const [charge, setCharge] = useState(EMPTY_CHARGE);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!request) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  const isOpen = request.closedAt === null;
  const { rentalItem } = request;
  const unpaid = unpaidCharge(request);

  // 실패해도 다시 불러온다. 다른 직원이 먼저 끝냈을 수 있다
  const run = async (send: () => Promise<unknown>) => {
    setRequestError('');
    setSubmitting(true);
    try {
      await send();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '처리하지 못했습니다. 다시 시도하세요'));
    } finally {
      setSubmitting(false);
      reload();
    }
  };
  const act = (action: 'start' | 'complete' | 'cancel' | 'reopen') =>
    void run(() => api.post(`/service-requests/${request.id}/${action}`));
  const saveCharge = async () => {
    await api.put(`/service-requests/${request.id}/charge`, readCharge(request, charge).body);
    setCharge(EMPTY_CHARGE);
  };
  // 완료하면 금액을 고칠 수 없어, 저장하지 않은 청구금액을 먼저 저장한다
  const complete = () => {
    const { isChanged, isValid } = readCharge(request, charge);
    if (!isValid) return setRequestError('청구금액을 다시 확인하세요');
    void run(async () => {
      if (isChanged) await saveCharge();
      await api.post(`/service-requests/${request.id}/complete`);
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${request.partner.name} AS`}
        description={rentalItem ? rentalItemLabel(rentalItem) : '우리가 빌려준 장비가 아니에요'}
        actions={
          <>
            <span className="flex items-center">
              <ServiceRequestStatusBadge status={request.status} />
            </span>
            {isOpen ? (
              <>
                <ButtonLink to={`/service-requests/${request.id}/edit`} variant="outline">
                  수정
                </ButtonLink>
                <Button variant="outline" disabled={submitting} onClick={() => act('cancel')}>
                  접수 취소
                </Button>
                {request.status === 'OPEN' && (
                  <Button variant="outline" disabled={submitting} onClick={() => act('start')}>
                    진행 시작
                  </Button>
                )}
                <Button disabled={submitting} onClick={complete}>
                  완료
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" disabled={submitting} onClick={() => act('reopen')}>
                  다시 열기
                </Button>
                {unpaid > 0 && <ButtonLink to={`/payments/new?partnerId=${request.partner.id}`}>입금 기록</ButtonLink>}
              </>
            )}
          </>
        }
      />
      {requestError && (
        <p role="alert" className="text-sm text-red-500">
          {requestError}
        </p>
      )}

      <Card title="접수 내용">
        <div className="space-y-4">
          <p className="text-sm whitespace-pre-line text-slate-950">{request.symptom}</p>
          <InfoList
            items={[
              [
                '거래처',
                <Link key="partner" to={`/partners/${request.partner.id}`} className="hover:underline">
                  {request.partner.name}
                </Link>,
              ],
              [
                '장비',
                rentalItem && (
                  <Link key="asset" to={`/assets/${rentalItem.asset.id}`} className="hover:underline">
                    {rentalItemLabel(rentalItem)}
                  </Link>
                ),
              ],
              ['연락할 사람', [request.contactName, request.contactPhone].filter(Boolean).join(' · ')],
              ['담당 직원', request.assigneeMember?.user.name ?? '미정'],
              ['방문 예정일', <DueDate key="due" date={dateOnly(request.visitDueOn)} active={isOpen} />],
              ['접수', `${new Date(request.createdAt).toLocaleString('ko-KR')} · ${request.actorMember.user.name}`],
              ...(request.inspection
                ? ([
                    [
                      '정기점검',
                      <Link
                        key="inspection"
                        to={`/rental-contracts/${request.inspection.contractId}`}
                        className="hover:underline"
                      >
                        {dateOnly(request.inspection.inspectedOn)} 점검에서 고침
                      </Link>,
                    ],
                  ] as [string, ReactNode][])
                : []),
              ...(request.startedAt
                ? [['진행 시작', new Date(request.startedAt).toLocaleString('ko-KR')] as [string, string]]
                : []),
              ...(request.closedAt
                ? [
                    [
                      SERVICE_REQUEST_STATUS_LABEL[request.status],
                      [new Date(request.closedAt).toLocaleString('ko-KR'), request.closedByMember?.user.name]
                        .filter(Boolean)
                        .join(' · '),
                    ] as [string, string],
                  ]
                : []),
              ...(request.dueDate
                ? ([
                    ['받은 돈', request.paidAmount > 0 && formatWon(request.paidAmount)],
                    ['받을 돈', unpaid > 0 && formatWon(unpaid)],
                    ['결제 기한', <DueDate key="payment" date={dateOnly(request.dueDate)} active={unpaid > 0} />],
                  ] as [string, ReactNode][])
                : []),
            ]}
          />
        </div>
      </Card>

      {rentalItem && <ServiceItemCard requestId={request.id} item={rentalItem} isOpen={isOpen} onChanged={reload} />}

      <Card title="방문 기록" flush>
        <WorkRecordList
          records={request.visits.map(({ id, visitedOn, work, actorMember, parts }) => ({
            id,
            date: visitedOn.slice(0, 10),
            work,
            memberName: actorMember.user.name,
            ...(parts.length > 0 && {
              note: `쓴 소모품: ${partsLabel(parts)}`,
              removeNotice: '쓴 소모품은 재고로 돌아와요',
            }),
          }))}
          title="방문 기록"
          disabled={submitting}
          onRemove={
            isOpen ? ({ id }) => void run(() => api.delete(`/service-requests/${request.id}/visits/${id}`)) : undefined
          }
        />
        {isOpen && (
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
            <ServiceVisitForm requestId={request.id} isRental={rentalItem !== null} onDone={reload} />
          </div>
        )}
      </Card>

      {request.status !== 'CANCELED' && (
        <ServiceChargeCard
          request={request}
          draft={charge}
          disabled={submitting}
          onChange={setCharge}
          onSave={() => void run(saveCharge)}
        />
      )}
    </div>
  );
}

export default ServiceRequestDetailPage;
