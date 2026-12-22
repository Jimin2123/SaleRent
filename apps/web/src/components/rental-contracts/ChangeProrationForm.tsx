import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { RentalContractDetail } from '@/api/rentalContracts';
import ProrationMethodField from '@/components/rental-contracts/ProrationMethodField';
import Button from '@/components/ui/Button';

interface ChangeProrationFormProps {
  contract: RentalContractDetail;
  onDone: () => void;
  onCancel: () => void;
}

// 진행 중인 계약의 달 중간 계산 방식을 바꾼다
function ChangeProrationForm({ contract, onDone, onCancel }: ChangeProrationFormProps) {
  const [method, setMethod] = useState(contract.prorationMethod);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post(`/rental-contracts/${contract.id}/proration-method`, { prorationMethod: method });
      onDone();
    } catch (err) {
      setError(apiErrorMessage(err, '바꾸지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} aria-label="계산 방식 변경" className="space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">
        계산 방식 변경: 아직 확정하지 않은 청구서부터 새 방식으로 계산해요
      </p>
      <ProrationMethodField value={method} onChange={setMethod} />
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

export default ChangeProrationForm;
