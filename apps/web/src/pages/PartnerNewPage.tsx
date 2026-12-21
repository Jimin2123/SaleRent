import { useNavigate } from 'react-router';

import { api } from '@/api/client';
import PageHeader from '@/components/layout/PageHeader';
import PartnerForm from '@/components/partners/PartnerForm';

function PartnerNewPage() {
  const navigate = useNavigate();

  return (
    // 폼 화면은 입력 칸이 지나치게 길어지지 않게 최대 1024px로 가운데 둔다
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="거래처 등록" description="이름과 구분, 거래처 종류만 넣어도 등록돼요" />
      <PartnerForm
        submitLabel="등록"
        cancelTo="/partners"
        onSubmit={async (input) => {
          await api.post('/partners', input);
          navigate('/partners');
        }}
      />
    </div>
  );
}

export default PartnerNewPage;
