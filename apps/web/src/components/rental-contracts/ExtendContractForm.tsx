import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { extendedEndDate, MONTHS_PATTERN, type RentalContractDetail } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface ExtendContractFormProps {
  contract: RentalContractDetail;
  onDone: () => void;
  onCancel: () => void;
}

// 연장: 늘릴 개월 수를 받아 새 만기일을 계산한다
function ExtendContractForm({ contract, onDone, onCancel }: ExtendContractFormProps) {
  const [months, setMonths] = useState('');
  const [error, setError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const current = contract.endDate.slice(0, 10);
  const endDate = MONTHS_PATTERN.test(months)
    ? extendedEndDate(contract.startDate.slice(0, 10), current, Number(months))
    : '';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!endDate) {
      setError('1~999 사이 개월 수로 입력하세요');
      return;
    }
    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/extend`, { endDate });
      onDone();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '연장하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="연장" className="space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">연장: 요금과 장비는 그대로 두고 만기일만 미뤄요</p>
      <div className="max-w-xs space-y-2">
        <TextField
          label="늘릴 기간 (개월)"
          required
          name="months"
          value={months}
          onChange={(e) => {
            setMonths(e.target.value.trim());
            setError('');
          }}
          inputMode="numeric"
          placeholder="12"
          autoFocus
          error={error}
        />
        <p role="status" className="text-sm text-slate-500">
          만기일 {current}
          {endDate && ` → ${endDate}`}
        </p>
      </div>
      {requestError && (
        <p role="alert" className="text-sm text-red-500">
          {requestError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          닫기
        </Button>
        <Button type="submit" disabled={submitting}>
          연장하기
        </Button>
      </div>
    </form>
  );
}

export default ExtendContractForm;
