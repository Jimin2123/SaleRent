import { useState, type FormEvent, type ReactNode } from 'react';

import { apiErrorMessage } from '@/api/error';
import { today } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface WorkRecordFormProps {
  // 폼 이름. 예: 방문 기록
  title: string;
  // 날짜 칸 이름. 예: 간 날
  dateLabel: string;
  workPlaceholder: string;
  // 저장하지 못했을 때 보여 줄 문구
  errorText?: string;
  onSubmit: (date: string, work: string) => Promise<void>;
  // 한 일 아래에 더 받을 입력. 있으면 저장 버튼은 그 아래에 둔다
  children?: ReactNode;
  // children의 입력을 확인한다. false면 저장하지 않는다
  validateMore?: () => boolean;
}

// 다녀온 날과 한 일을 적는다 (AS 방문, 정기점검). 날짜는 오늘까지
function WorkRecordForm({
  title,
  dateLabel,
  workPlaceholder,
  errorText = '저장하지 못했습니다. 다시 시도하세요',
  onSubmit,
  children,
  validateMore = () => true,
}: WorkRecordFormProps) {
  const [errors, setErrors] = useState<{ date?: string; work?: string }>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    const date = String(form.get('date') ?? '');
    const work = String(form.get('work') ?? '').trim();
    const found = {
      date: !date ? `${dateLabel}을 입력하세요` : date > today() ? '오늘까지만 적을 수 있어요' : undefined,
      work: work ? undefined : '한 일을 입력하세요',
    };
    setErrors(found);
    const isMoreValid = validateMore();
    if (found.date || found.work || !isMoreValid) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await onSubmit(date, work);
      formElement.reset();
    } catch (err) {
      setRequestError(apiErrorMessage(err, errorText));
    } finally {
      setSubmitting(false);
    }
  };

  const submitButton = (
    <Button type="submit" disabled={submitting}>
      기록 추가
    </Button>
  );

  return (
    <form onSubmit={handleSubmit} noValidate aria-label={title} className="space-y-2">
      <div className="flex flex-wrap items-start gap-2">
        <div className="w-44">
          <TextField
            type="date"
            name="date"
            aria-label={dateLabel}
            defaultValue={today()}
            max={today()}
            error={errors.date}
          />
        </div>
        <div className="min-w-64 flex-1">
          <TextField
            name="work"
            aria-label="한 일"
            placeholder={workPlaceholder}
            maxLength={1000}
            error={errors.work}
          />
        </div>
        {!children && submitButton}
      </div>
      {children}
      {children && <div className="flex justify-end pt-2">{submitButton}</div>}
      {requestError && (
        <p role="alert" className="text-sm text-red-500">
          {requestError}
        </p>
      )}
    </form>
  );
}

export default WorkRecordForm;
