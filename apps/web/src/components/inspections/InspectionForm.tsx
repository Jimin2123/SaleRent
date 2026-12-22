import { api } from '@/api/client';
import WorkRecordForm from '@/components/form/WorkRecordForm';

// 점검한 날과 한 일을 계약에 적는다
function InspectionForm({ contractId, onDone }: { contractId: string; onDone: () => void }) {
  return (
    <WorkRecordForm
      title="점검 기록"
      dateLabel="점검한 날"
      workPlaceholder="한 일, 예: 롤러 청소, 토너 교환"
      errorText="저장하지 못했습니다. 점검한 날에 장비가 나가 있었는지 확인하세요"
      onSubmit={async (inspectedOn, work) => {
        await api.post('/inspections', { contractId, inspectedOn, work });
        onDone();
      }}
    />
  );
}

export default InspectionForm;
