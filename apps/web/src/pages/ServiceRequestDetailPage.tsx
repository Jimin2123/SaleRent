import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { dateOnly } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { rentalItemLabel, SERVICE_REQUEST_STATUS_LABEL, type ServiceVisit } from '@/api/serviceRequests';
import PageHeader from '@/components/layout/PageHeader';
import ServiceItemCard from '@/components/service-requests/ServiceItemCard';
import ServiceRequestStatusBadge from '@/components/service-requests/ServiceRequestStatusBadge';
import VisitDue from '@/components/service-requests/VisitDue';
import VisitForm from '@/components/service-requests/VisitForm';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import InfoList from '@/components/ui/InfoList';
import TextButton from '@/components/ui/TextButton';
import useServiceRequest from '@/hooks/useServiceRequest';

// AS 상세: 접수 내용과 방문 기록, 고장 난 장비의 교체·회수, 완료·취소·다시 열기
// 끝난 접수는 고칠 수 없어 입력 칸과 수정 버튼을 보여 주지 않는다
function ServiceRequestDetailPage() {
  const { id = '' } = useParams();
  const { request, error, reload } = useServiceRequest(id);
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!request) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  const isOpen = request.status === 'OPEN';
  const { rentalItem } = request;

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
  const act = (action: 'complete' | 'cancel' | 'reopen') =>
    void run(() => api.post(`/service-requests/${request.id}/${action}`));
  const removeVisit = (visit: ServiceVisit) => {
    if (!window.confirm(`${dateOnly(visit.visitedOn)} 방문 기록을 지울까요? 지운 기록은 되살릴 수 없어요`)) return;
    void run(() => api.delete(`/service-requests/${request.id}/visits/${visit.id}`));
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
                <Button disabled={submitting} onClick={() => act('complete')}>
                  완료
                </Button>
              </>
            ) : (
              <Button variant="outline" disabled={submitting} onClick={() => act('reopen')}>
                다시 열기
              </Button>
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
              ['방문 예정일', <VisitDue key="due" request={request} />],
              ['접수', `${new Date(request.createdAt).toLocaleString('ko-KR')} · ${request.actorMember.user.name}`],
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
            ]}
          />
        </div>
      </Card>

      {rentalItem && <ServiceItemCard requestId={request.id} item={rentalItem} isOpen={isOpen} onChanged={reload} />}

      <Card title="방문 기록" flush>
        {request.visits.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">아직 방문 기록이 없습니다</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {request.visits.map((visit) => (
              <li key={visit.id} className="flex items-start gap-4 px-5 py-3">
                <span className="flex-none text-slate-500">{dateOnly(visit.visitedOn)}</span>
                <span className="min-w-0 flex-1 break-words whitespace-pre-line text-slate-950">{visit.work}</span>
                <span className="flex-none text-slate-500">{visit.actorMember.user.name}</span>
                {isOpen && (
                  <TextButton
                    disabled={submitting}
                    onClick={() => removeVisit(visit)}
                    aria-label={`${dateOnly(visit.visitedOn)} 방문 기록 지우기`}
                  >
                    지우기
                  </TextButton>
                )}
              </li>
            ))}
          </ul>
        )}
        {isOpen && (
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
            <VisitForm requestId={request.id} onDone={reload} />
          </div>
        )}
      </Card>
    </div>
  );
}

export default ServiceRequestDetailPage;
