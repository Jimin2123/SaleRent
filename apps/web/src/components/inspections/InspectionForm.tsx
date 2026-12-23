import { useState } from 'react';

import { api } from '@/api/client';
import type { InspectionRecord, InspectionRepair } from '@/api/inspections';
import { parseAmount } from '@/api/rentalContracts';
import { partErrors, type PartDraft, type PartErrors } from '@/api/serviceRequests';
import ChoiceOption from '@/components/form/ChoiceOption';
import WorkRecordForm from '@/components/form/WorkRecordForm';
import InspectionRepairFields from '@/components/inspections/InspectionRepairFields';
import ServicePartsField from '@/components/service-requests/ServicePartsField';

interface InspectionFormProps {
  contractId: string;
  onDone: (record: InspectionRecord) => void;
}

// 점검한 날과 한 일, 쓴 소모품을 계약에 적는다. 고친 것이 있으면 완료한 AS로도 남는다
function InspectionForm({ contractId, onDone }: InspectionFormProps) {
  const [parts, setParts] = useState<PartDraft[]>([]);
  // 고친 것이 없으면 null
  const [repair, setRepair] = useState<InspectionRepair | null>(null);
  const [errors, setErrors] = useState<{ parts: PartErrors; repair: Partial<InspectionRepair> }>(NO_ERRORS);

  const validate = () => {
    const found: typeof errors = { parts: partErrors(parts), repair: {} };
    if (repair && !repair.rentalItemId) found.repair.rentalItemId = '고친 장비를 고르세요';
    if (repair && !repair.symptom.trim()) found.repair.symptom = '증상을 입력하세요';
    setErrors(found);
    return Object.keys({ ...found.parts, ...found.repair }).length === 0;
  };

  return (
    <WorkRecordForm
      title="점검 기록"
      dateLabel="점검한 날"
      workPlaceholder="한 일, 예: 롤러 청소, 토너 교환"
      errorText="저장하지 못했습니다. 점검한 날에 장비가 나가 있었는지 확인하세요"
      validateMore={validate}
      onSubmit={async (inspectedOn, work) => {
        const { data } = await api.post<InspectionRecord>('/inspections', {
          contractId,
          inspectedOn,
          work,
          ...(repair && { repair }),
          parts: parts.map(({ item, quantity }) => ({ productId: item.product.id, quantity: parseAmount(quantity) })),
        });
        setParts([]);
        setRepair(null);
        onDone(data);
      }}
    >
      <ServicePartsField parts={parts} errors={errors.parts} onChange={setParts} />
      <div className="flex flex-wrap items-center gap-3 pt-2 text-sm text-slate-500">
        <div className="w-40">
          <ChoiceOption
            type="checkbox"
            label="고친 것이 있어요"
            checked={repair !== null}
            onChange={(e) => setRepair(e.target.checked ? { rentalItemId: '', symptom: '' } : null)}
          />
        </div>
        {repair && '완료한 AS로도 남아요. 받을 돈이 있으면 그 AS를 다시 열어 적으세요'}
      </div>
      {repair && (
        <InspectionRepairFields contractId={contractId} repair={repair} errors={errors.repair} onChange={setRepair} />
      )}
    </WorkRecordForm>
  );
}

const NO_ERRORS = { parts: {}, repair: {} };

export default InspectionForm;
