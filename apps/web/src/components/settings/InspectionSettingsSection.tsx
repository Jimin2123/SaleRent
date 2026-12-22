import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { INSPECTION_MONTHS_ERROR, parseInspectionMonths, type InspectionSettings } from '@/api/inspections';
import InspectionMonthsField from '@/components/inspections/InspectionMonthsField';
import Button from '@/components/ui/Button';
import useFetch from '@/hooks/useFetch';

// 회사의 기본 점검 주기. 이미 있는 계약은 바뀌지 않는다
function InspectionSettingsSection() {
  const { data, error } = useFetch<InspectionSettings>(
    '/company/inspection-settings',
    {},
    '정기점검 설정을 불러오지 못했습니다',
  );
  // 고친 값. 아직 고치지 않았으면 null
  const [picked, setPicked] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const months = picked ?? String(data?.inspectionMonths ?? '');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    const inspectionMonths = parseInspectionMonths(months);
    const isInvalid = Number.isNaN(inspectionMonths);
    setFieldError(isInvalid ? INSPECTION_MONTHS_ERROR : '');
    if (isInvalid) return;
    setSubmitting(true);
    try {
      await api.patch('/company/inspection-settings', { inspectionMonths });
      setMessage({ text: '저장했어요', error: false });
    } catch (err) {
      setMessage({ text: apiErrorMessage(err, '저장하지 못했습니다. 다시 시도하세요'), error: true });
    } finally {
      setSubmitting(false);
    }
  };

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  return (
    <form onSubmit={handleSubmit} noValidate aria-label="정기점검 설정" className="space-y-4">
      <div className="space-y-2">
        <div className="max-w-xs">
          <InspectionMonthsField value={months} onChange={setPicked} error={fieldError} />
        </div>
        <p className="text-sm text-slate-500">
          새로 등록하는 계약에 처음 채워지는 값이에요. 이미 있는 계약은 계약 상세에서 바꿀 수 있어요
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!data || submitting}>
          저장
        </Button>
        {message && (
          <p
            role={message.error ? 'alert' : 'status'}
            className={`text-sm ${message.error ? 'text-red-500' : 'text-slate-500'}`}
          >
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}

export default InspectionSettingsSection;
