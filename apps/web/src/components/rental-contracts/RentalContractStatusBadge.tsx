import {
  isExpired,
  RENTAL_CONTRACT_STATUS_LABEL,
  type RentalContractDetail,
  type RentalContractStatus,
} from '@/api/rentalContracts';

// 계약 상태. 만기가 지난 진행 중 계약에는 '만기 지남'을 함께 보여 준다
function RentalContractStatusBadge({ contract }: { contract: Pick<RentalContractDetail, 'status' | 'endDate'> }) {
  return (
    <span className="inline-flex gap-1 whitespace-nowrap">
      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[contract.status]}`}>
        {RENTAL_CONTRACT_STATUS_LABEL[contract.status]}
      </span>
      {isExpired(contract) && (
        <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">만기 지남</span>
      )}
    </span>
  );
}

const STATUS_CLASS: Record<RentalContractStatus, string> = {
  DRAFT: 'bg-amber-50 text-amber-700',
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  ENDED: 'bg-slate-100 text-slate-500',
  CANCELED: 'bg-slate-100 text-slate-500',
};

export default RentalContractStatusBadge;
