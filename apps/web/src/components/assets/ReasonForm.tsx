import { useState, type FormEvent } from 'react';

import { apiErrorMessage } from '@/api/error';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface ReasonFormProps {
  // 예: 폐기, 정정
  title: string;
  confirmLabel: string;
  placeholder: string;
  maxLength?: number;
  onSubmit: (reason: string | undefined) => Promise<void>;
  onCancel: () => void;
}

// 상태 변경·정정 전에 사유를 받는 한 줄. 사유는 선택이다
function ReasonForm({ title, confirmLabel, placeholder, maxLength = 255, onSubmit, onCancel }: ReasonFormProps) {
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get('reason') ?? '').trim();
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(reason || undefined);
    } catch (err) {
      setError(apiErrorMessage(err, '처리하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">{title}</p>
      <div className="flex flex-wrap gap-2">
        <div className="min-w-64 flex-1">
          <TextField name="reason" aria-label="사유" placeholder={placeholder} maxLength={maxLength} autoFocus />
        </div>
        <Button type="submit" disabled={submitting}>
          {confirmLabel}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          취소
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
    </form>
  );
}

export default ReasonForm;
