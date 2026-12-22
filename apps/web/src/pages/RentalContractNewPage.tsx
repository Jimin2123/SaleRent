import { useNavigate, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { renewalDraft, type RentalContractDetail } from '@/api/rentalContracts';
import PageHeader from '@/components/layout/PageHeader';
import RentalContractForm from '@/components/rental-contracts/RentalContractForm';
import useRentalContract from '@/hooks/useRentalContract';

// 계약 등록. 주소에 ?from=<이전 계약 id>가 있으면 그 계약 내용을 채운 재계약
function RentalContractNewPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const from = params.get('from') ?? undefined;
  const { contract, error } = useRentalContract(from);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={from ? '재계약' : '렌탈 계약 등록'}
        description={
          from
            ? '이전 계약 내용으로 채웠어요. 계속 쓰는 장비는 새 계약에서 출고하면 반납 없이 이어져요'
            : '작성 중으로 저장돼요. 장비를 출고하기 전까지 고칠 수 있어요'
        }
      />
      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : from && !contract ? (
        <p className="text-sm text-slate-500">불러오는 중…</p>
      ) : (
        <RentalContractForm
          initial={contract ? renewalDraft(contract) : undefined}
          submitLabel="등록"
          cancelTo={from ? `/rental-contracts/${from}` : '/rental-contracts'}
          onSubmit={async (input) => {
            const { data } = await api.post<RentalContractDetail>('/rental-contracts', {
              ...input,
              renewedFromId: from,
            });
            navigate(`/rental-contracts/${data.id}`);
          }}
        />
      )}
    </div>
  );
}

export default RentalContractNewPage;
