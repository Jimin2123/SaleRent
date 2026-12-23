import { useId } from 'react';

import type { InspectionRepair } from '@/api/inspections';
import type { RentalContractDetail } from '@/api/rentalContracts';
import { rentalItemLabel } from '@/api/serviceRequests';
import FieldError from '@/components/form/FieldError';
import TextField from '@/components/form/TextField';
import useFetch from '@/hooks/useFetch';

interface InspectionRepairFieldsProps {
  contractId: string;
  repair: InspectionRepair;
  errors: Partial<InspectionRepair>;
  onChange: (repair: InspectionRepair) => void;
}

// 점검하면서 고친 장비와 증상. 그날 나가 있던 장비인지는 저장할 때 API가 확인한다
function InspectionRepairFields({ contractId, repair, errors, onChange }: InspectionRepairFieldsProps) {
  const { data: contract, error } = useFetch<RentalContractDetail>(
    `/rental-contracts/${contractId}`,
    {},
    '계약의 장비를 불러오지 못했습니다',
  );
  const errorId = useId();
  const items = contract?.items.filter((item) => item.dispatchedAt !== null) ?? [];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-2">
        <span className="block text-sm leading-none font-medium text-slate-950">
          고친 장비 <span className="text-red-500">*</span>
        </span>
        <select
          value={repair.rentalItemId}
          onChange={(e) => onChange({ ...repair, rentalItemId: e.target.value })}
          aria-invalid={errors.rentalItemId ? true : undefined}
          aria-describedby={errors.rentalItemId || error ? errorId : undefined}
          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950 aria-invalid:border-red-500"
        >
          <option value="">{contract ? '장비를 고르세요' : '불러오는 중…'}</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {rentalItemLabel(item)}
              {item.returnedAt && ` · ${item.returnedAt.slice(0, 10)} 반납`}
            </option>
          ))}
        </select>
        {(errors.rentalItemId || error) && <FieldError id={errorId}>{errors.rentalItemId || error}</FieldError>}
      </label>
      <TextField
        label="증상"
        required
        value={repair.symptom}
        onChange={(e) => onChange({ ...repair, symptom: e.target.value })}
        maxLength={500}
        placeholder="예: 종이 걸림"
        error={errors.symptom}
      />
    </div>
  );
}

export default InspectionRepairFields;
