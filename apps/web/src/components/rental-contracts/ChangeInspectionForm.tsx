import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { MONTH_DAY_ERROR, MONTH_DAY_PATTERN, type RentalContractDetail } from '@/api/rentalContracts';
import InspectionCycleFields from '@/components/inspections/InspectionCycleFields';
import Button from '@/components/ui/Button';

interface ChangeInspectionFormProps {
  contract: RentalContractDetail;
  onDone: () => void;
  onCancel: () => void;
}

// 진행 중인 계약의 정기점검 주기와 점검일을 바꾼다
function ChangeInspectionForm({ contract, onDone, onCancel }: ChangeInspectionFormProps) {
  const [months, setMonths] = useState(String(contract.inspectionMonths ?? ''));
  const [day, setDay] = useState(String(contract.inspectionDay ?? ''));
  const [dayError, setDayError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isInvalid = months !== '' && day !== '' && !MONTH_DAY_PATTERN.test(day);
    setDayError(isInvalid ? MONTH_DAY_ERROR : '');
    if (isInvalid) return;
    setError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/inspection-cycle`, {
        inspectionMonths: months ? Number(months) : null,
        inspectionDay: months && day ? Number(day) : null,
      });
      onDone();
    } catch (err) {
      setError(apiErrorMessage(err, '바꾸지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="점검 주기 변경"
      className="space-y-4 rounded-lg bg-slate-50 p-4"
    >
      <p className="text-sm font-semibold text-slate-950">
        점검 주기 변경: 마지막 점검일(없으면 처음 출고한 날)부터 새 주기로 다시 세요
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <InspectionCycleFields
          months={months}
          day={day}
          onChangeMonths={setMonths}
          onChangeDay={setDay}
          dayError={dayError}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          닫기
        </Button>
        <Button type="submit" disabled={submitting}>
          바꾸기
        </Button>
      </div>
    </form>
  );
}

export default ChangeInspectionForm;
