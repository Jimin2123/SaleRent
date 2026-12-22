import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { BillingSettings, ProrationMethod } from '@/api/rentalContracts';
import ProrationMethodField from '@/components/rental-contracts/ProrationMethodField';
import Button from '@/components/ui/Button';
import useFetch from '@/hooks/useFetch';

// 회사의 청구 기본값. 새로 등록하는 계약에 처음 채워진다
function BillingSettingsSection() {
  const { data, error } = useFetch<BillingSettings>('/company/billing-settings', {}, '청구 설정을 불러오지 못했습니다');
  const [picked, setPicked] = useState<ProrationMethod>();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const method = picked ?? data?.prorationMethod;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      await api.patch('/company/billing-settings', { prorationMethod: method });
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
    <form onSubmit={handleSubmit} aria-label="청구 설정" className="space-y-4">
      <p className="text-sm text-slate-500">
        새로 등록하는 계약에 처음 채워지는 값이에요. 이미 있는 계약은 계약 상세에서 바꿀 수 있어요
      </p>
      <ProrationMethodField value={method} onChange={setPicked} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!method || submitting}>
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

export default BillingSettingsSection;
