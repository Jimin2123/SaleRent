import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { BillingSettings } from '@/api/rentalContracts';
import ProrationMethodField from '@/components/rental-contracts/ProrationMethodField';
import PaymentDueMonthField from '@/components/settings/PaymentDueMonthField';
import SaleVatField from '@/components/settings/SaleVatField';
import Button from '@/components/ui/Button';
import useFetch from '@/hooks/useFetch';

// 회사의 청구 기준. 이미 있는 계약과 확정한 청구서, 등록한 판매는 바뀌지 않는다
function BillingSettingsSection() {
  const { data, error } = useFetch<BillingSettings>('/company/billing-settings', {}, '청구 설정을 불러오지 못했습니다');
  // 바꾼 값만 담는다
  const [picked, setPicked] = useState<Partial<BillingSettings>>({});
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const settings = { ...data, ...picked };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      await api.patch('/company/billing-settings', settings);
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
      <div className="space-y-2">
        <ProrationMethodField
          value={settings.prorationMethod}
          onChange={(prorationMethod) => setPicked({ ...picked, prorationMethod })}
        />
        <p className="text-sm text-slate-500">
          새로 등록하는 계약에 처음 채워지는 값이에요. 이미 있는 계약은 계약 상세에서 바꿀 수 있어요
        </p>
      </div>
      <PaymentDueMonthField
        value={settings.paymentDueMonth}
        onChange={(paymentDueMonth) => setPicked({ ...picked, paymentDueMonth })}
      />
      <SaleVatField
        value={settings.saleVatIncluded}
        onChange={(saleVatIncluded) => setPicked({ ...picked, saleVatIncluded })}
      />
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

export default BillingSettingsSection;
