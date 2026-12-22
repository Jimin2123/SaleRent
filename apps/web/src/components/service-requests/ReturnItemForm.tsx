import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { moveDateError, readCounters, today } from '@/api/rentalContracts';
import type { ServiceDetailItem } from '@/api/serviceRequests';
import TextField from '@/components/form/TextField';
import CounterFields from '@/components/rental-contracts/CounterFields';
import Button from '@/components/ui/Button';

interface ReturnItemFormProps {
  requestId: string;
  item: ServiceDetailItem;
  onDone: () => void;
  onCancel: () => void;
}

// 회수: 고장 난 장비만 먼저 돌려받는다. 계약은 그대로 두고 대신할 장비는 나중에 보낸다
function ReturnItemForm({ requestId, item, onDone, onCancel }: ReturnItemFormProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const date = String(form.get('date') ?? '');
    const found: Record<string, string> = {};
    const dateError = moveDateError(date, [item]);
    if (dateError) found.date = dateError;
    const counters = readCounters(form, item, 'end', found);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/service-requests/${requestId}/return`, { date, ...counters });
      onDone();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '처리하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="회수" className="space-y-4 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">
        회수: {item.asset.assetNo}만 가져오고, 대신할 장비는 나중에 보내요
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <TextField
          label="회수일"
          required
          type="date"
          name="date"
          defaultValue={today()}
          max={today()}
          error={errors.date}
          autoFocus
        />
      </div>
      <CounterFields item={item} assetNo={item.asset.assetNo} kind="end" errors={errors} />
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
          회수하기
        </Button>
      </div>
    </form>
  );
}

export default ReturnItemForm;
