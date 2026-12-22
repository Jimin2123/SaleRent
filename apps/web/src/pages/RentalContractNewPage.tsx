import { useNavigate } from 'react-router';

import { api } from '@/api/client';
import type { RentalContractDetail } from '@/api/rentalContracts';
import PageHeader from '@/components/layout/PageHeader';
import RentalContractForm from '@/components/rental-contracts/RentalContractForm';

function RentalContractNewPage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="렌탈 계약 등록" description="작성 중으로 저장돼요. 장비를 출고하기 전까지 고칠 수 있어요" />
      <RentalContractForm
        submitLabel="등록"
        cancelTo="/rental-contracts"
        onSubmit={async (input) => {
          const { data } = await api.post<RentalContractDetail>('/rental-contracts', input);
          navigate(`/rental-contracts/${data.id}`);
        }}
      />
    </div>
  );
}

export default RentalContractNewPage;
