import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { INSPECTION_MONTHS_ERROR, parseInspectionMonths } from '@/api/inspections';
import type { RentalContractDetail } from '@/api/rentalContracts';
import InspectionMonthsField from '@/components/inspections/InspectionMonthsField';
import Button from '@/components/ui/Button';

interface ChangeInspectionFormProps {
  contract: RentalContractDetail;
  onDone: () => void;
  onCancel: () => void;
}

// 진행 중인 계약의 정기점검 주기를 바꾼다
function ChangeInspectionForm({ contract, onDone, onCancel }: ChangeInspectionFormProps) {
  const [months, setMonths] = useState(String(contract.inspectionMonths ?? ''));
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const inspectionMonths = parseInspectionMonths(months);
    const isInvalid = Number.isNaN(inspectionMonths);
    setFieldError(isInvalid ? INSPECTION_MONTHS_ERROR : '');
    if (isInvalid) return;
    setError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/inspection-cycle`, { inspectionMonths });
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
      <div className="max-w-xs">
        <InspectionMonthsField value={months} onChange={setMonths} error={fieldError} />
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
