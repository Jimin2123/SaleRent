import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { today } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

// 방문 한 번을 적는다. 간 날은 오늘까지
function VisitForm({ requestId, onDone }: { requestId: string; onDone: () => void }) {
  const [errors, setErrors] = useState<{ visitedOn?: string; work?: string }>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    const visitedOn = String(form.get('visitedOn') ?? '');
    const work = String(form.get('work') ?? '').trim();
    const found = {
      visitedOn: !visitedOn ? '간 날을 입력하세요' : visitedOn > today() ? '오늘까지만 적을 수 있어요' : undefined,
      work: work ? undefined : '한 일을 입력하세요',
    };
    setErrors(found);
    if (found.visitedOn || found.work) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/service-requests/${requestId}/visits`, { visitedOn, work });
      formElement.reset();
      onDone();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '저장하지 못했습니다. 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="방문 기록" className="space-y-2">
      <div className="flex flex-wrap items-start gap-2">
        <div className="w-44">
          <TextField
            type="date"
            name="visitedOn"
            aria-label="간 날"
            defaultValue={today()}
            max={today()}
            error={errors.visitedOn}
          />
        </div>
        <div className="min-w-64 flex-1">
          <TextField
            name="work"
            aria-label="한 일"
            placeholder="한 일, 예: 정착기 교환"
            maxLength={1000}
            error={errors.work}
          />
        </div>
        <Button type="submit" disabled={submitting}>
          기록 추가
        </Button>
      </div>
      {requestError && (
        <p role="alert" className="text-sm text-red-500">
          {requestError}
        </p>
      )}
    </form>
  );
}

export default VisitForm;
