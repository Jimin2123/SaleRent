import { useNavigate, useParams } from 'react-router';

import { api } from '@/api/client';
import PageHeader from '@/components/layout/PageHeader';
import PartnerForm from '@/components/partners/PartnerForm';
import usePartner from '@/hooks/usePartner';

// 거래처 기본 정보 수정. 담당자·장소는 상세 화면의 탭에서 고친다
function PartnerEditPage() {
  const { id } = useParams();
  const { partner, error } = usePartner(id);
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="거래처 수정" description={partner?.name} />
      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        partner && (
          <PartnerForm
            initial={partner}
            submitLabel="저장"
            cancelTo={`/partners/${partner.id}`}
            onSubmit={async (input) => {
              await api.patch(`/partners/${partner.id}`, input);
              navigate(`/partners/${partner.id}`);
            }}
          />
        )
      )}
    </div>
  );
}

export default PartnerEditPage;
