import { useState } from 'react';

import { api } from '@/api/client';
import { parseAmount } from '@/api/rentalContracts';
import { partErrors, type PartDraft, type PartErrors } from '@/api/serviceRequests';
import WorkRecordForm from '@/components/form/WorkRecordForm';
import ServicePartsField from '@/components/service-requests/ServicePartsField';

interface ServiceVisitFormProps {
  requestId: string;
  // 빌려준 장비의 AS인지
  isRental: boolean;
  onDone: () => void;
}

// AS로 다녀온 날과 한 일, 쓴 소모품을 적는다. 쓴 소모품은 저장할 때 재고에서 빠지고 청구금액에 더해진다
function ServiceVisitForm({ requestId, isRental, onDone }: ServiceVisitFormProps) {
  const [parts, setParts] = useState<PartDraft[]>([]);
  const [errors, setErrors] = useState<PartErrors>({});

  return (
    <WorkRecordForm
      title="방문 기록"
      dateLabel="간 날"
      workPlaceholder="한 일, 예: 정착기 교환"
      validateMore={() => {
        const found = partErrors(parts);
        setErrors(found);
        return Object.keys(found).length === 0;
      }}
      onSubmit={async (visitedOn, work) => {
        await api.post(`/service-requests/${requestId}/visits`, {
          visitedOn,
          work,
          parts: parts.map(({ item, quantity, unitPrice }) => ({
            productId: item.product.id,
            quantity: parseAmount(quantity),
            unitPrice: parseAmount(unitPrice),
          })),
        });
        setParts([]);
        onDone();
      }}
    >
      <ServicePartsField
        parts={parts}
        errors={errors}
        onChange={setParts}
        // 빌려준 장비는 소모품을 무상으로 주는 때가 많다
        defaultPrice={(item) => (isRental ? '0' : String(item.product.defaultSalePrice ?? ''))}
      />
    </WorkRecordForm>
  );
}

export default ServiceVisitForm;
