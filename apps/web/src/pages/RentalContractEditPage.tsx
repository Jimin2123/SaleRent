import { useNavigate, useParams } from 'react-router';

import { api } from '@/api/client';
import PageHeader from '@/components/layout/PageHeader';
import RentalContractForm from '@/components/rental-contracts/RentalContractForm';
import useRentalContract from '@/hooks/useRentalContract';

// 작성 중인 계약만 수정한다 (API도 막는다)
function RentalContractEditPage() {
  const { id } = useParams();
  const { contract, error } = useRentalContract(id);
  const navigate = useNavigate();
  const message = error || (contract && contract.status !== 'DRAFT' && '작성 중인 계약만 고칠 수 있어요');

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="렌탈 계약 수정" description={contract?.contractNo} />
      {message ? (
        <p role="alert" className="text-sm text-red-500">
          {message}
        </p>
      ) : (
        contract && (
          <RentalContractForm
            initial={contract}
            submitLabel="저장"
            cancelTo={`/rental-contracts/${contract.id}`}
            onSubmit={async (input) => {
              await api.patch(`/rental-contracts/${contract.id}`, input);
              navigate(`/rental-contracts/${contract.id}`);
            }}
          />
        )
      )}
    </div>
  );
}

export default RentalContractEditPage;
