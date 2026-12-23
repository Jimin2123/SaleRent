import { useNavigate, useParams } from 'react-router';

import { api } from '@/api/client';
import PageHeader from '@/components/layout/PageHeader';
import ServiceRequestForm from '@/components/service-requests/ServiceRequestForm';
import usePartner from '@/hooks/usePartner';
import useServiceRequest from '@/hooks/useServiceRequest';

// 끝나지 않은 접수만 고친다 (API도 막는다). 거래처를 잘못 골랐으면 취소하고 다시 접수한다
function ServiceRequestEditPage() {
  const { id = '' } = useParams();
  const { request, error } = useServiceRequest(id);
  // 담당자를 못 불러와도 직접 써서 고칠 수 있다
  const { partner } = usePartner(request?.partner.id);
  const navigate = useNavigate();
  const message = error || (request && request.closedAt !== null && '끝난 AS는 고칠 수 없어요. 고치려면 다시 여세요');

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="AS 접수 수정" />
      {message ? (
        <p role="alert" className="text-sm text-red-500">
          {message}
        </p>
      ) : (
        request && (
          <ServiceRequestForm
            partnerId={request.partner.id}
            partner={
              <p className="flex items-center gap-3 text-sm text-slate-950">
                <span className="text-slate-500">거래처</span>
                <span className="font-semibold">{request.partner.name}</span>
              </p>
            }
            contacts={partner?.contacts ?? []}
            initial={request}
            submitLabel="저장"
            cancelTo={`/service-requests/${request.id}`}
            onSubmit={async (input) => {
              await api.patch(`/service-requests/${request.id}`, input);
              navigate(`/service-requests/${request.id}`);
            }}
          />
        )
      )}
    </div>
  );
}

export default ServiceRequestEditPage;
