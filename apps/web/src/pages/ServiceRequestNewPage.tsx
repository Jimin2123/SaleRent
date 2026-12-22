import { useNavigate, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import type { ServiceRequestDetail } from '@/api/serviceRequests';
import SearchPicker from '@/components/form/SearchPicker';
import PageHeader from '@/components/layout/PageHeader';
import ServiceRequestForm from '@/components/service-requests/ServiceRequestForm';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import usePartner from '@/hooks/usePartner';

// AS 접수. 거래처와 미리 고를 장비는 주소(?partnerId=&rentalItemId=)에 둔다
function ServiceRequestNewPage() {
  const [params, setParams] = useSearchParams();
  const partnerId = params.get('partnerId');

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="AS 접수" />
      {partnerId ? (
        <PartnerServiceRequest
          key={partnerId}
          partnerId={partnerId}
          rentalItemId={params.get('rentalItemId') ?? undefined}
          onChangePartner={() => setParams({})}
        />
      ) : (
        <Card>
          <SearchPicker<{ id: string; name: string }>
            label="거래처"
            required
            placeholder="이름 · 사업자번호 · 전화를 넣고 엔터 (비우고 엔터면 전체)"
            path="/partners"
            params={{ role: 'CUSTOMER' }}
            itemLabel={(partner) => partner.name}
            onPick={(partner) => setParams({ partnerId: partner.id })}
          />
        </Card>
      )}
    </div>
  );
}

interface PartnerServiceRequestProps {
  partnerId: string;
  rentalItemId?: string;
  onChangePartner: () => void;
}

function PartnerServiceRequest({ partnerId, rentalItemId, onChangePartner }: PartnerServiceRequestProps) {
  const { partner, error } = usePartner(partnerId);
  const navigate = useNavigate();

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!partner) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  return (
    <ServiceRequestForm
      partnerId={partnerId}
      partner={
        <p className="flex items-center gap-3 text-sm text-slate-950">
          <span className="text-slate-500">거래처</span>
          <span className="font-semibold">{partner.name}</span>
          <TextButton onClick={onChangePartner} aria-label="거래처 바꾸기">
            바꾸기
          </TextButton>
        </p>
      }
      contacts={partner.contacts}
      defaultItemId={rentalItemId}
      submitLabel="접수"
      cancelTo="/service-requests"
      onSubmit={async (input) => {
        const { data } = await api.post<ServiceRequestDetail>('/service-requests', { partnerId, ...input });
        navigate(`/service-requests/${data.id}`);
      }}
    />
  );
}

export default ServiceRequestNewPage;
