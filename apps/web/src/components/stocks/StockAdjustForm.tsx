import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface StockAdjustFormProps {
  productId: string;
  // ADJUSTMENT: 실제 수량을 받아 차이만큼 맞춘다, DISPOSAL: 폐기 수량을 받는다
  reason: 'ADJUSTMENT' | 'DISPOSAL';
  current: number;
  // 단위가 없는 품목이면 빈 문자열
  unit: string;
  onDone: () => void;
  onCancel: () => void;
}

// 재고 조정·폐기 입력 줄. 보내기 전에 수량을 확인해 칸 아래에 알려 준다
function StockAdjustForm({ productId, reason, current, unit, onDone, onCancel }: StockAdjustFormProps) {
  const [quantityError, setQuantityError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isAdjust = reason === 'ADJUSTMENT';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const raw = String(form.get('quantity') ?? '').trim();
    const memo = String(form.get('memo') ?? '').trim();
    const value = /^\d+$/.test(raw) ? Number(raw) : null;

    let message = '';
    if (value === null) message = '0 이상 숫자로 입력하세요';
    else if (isAdjust && value === current) message = '지금 수량과 같아요';
    else if (!isAdjust && value === 0) message = '1 이상 입력하세요';
    else if (!isAdjust && value > current) message = `지금 수량(${current}${unit})보다 많이 폐기할 수 없어요`;
    setQuantityError(message);
    if (message || value === null) {
      e.currentTarget.querySelector<HTMLInputElement>('[name="quantity"]')?.focus();
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await api.post(`/stocks/${productId}/adjustments`, {
        reason,
        quantityDelta: isAdjust ? value - current : -value,
        memo: memo || undefined,
      });
      onDone();
    } catch (err) {
      setError(apiErrorMessage(err, '처리하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">
        {isAdjust ? '조정: 실제 수량을 넣으면 차이만큼 맞춰요 (기초 입력도 여기서)' : '폐기: 못 쓰게 된 수량을 줄여요'}
      </p>
      <div className="flex flex-wrap items-start gap-2">
        <div className="w-40">
          <TextField
            name="quantity"
            aria-label={isAdjust ? '실제 수량' : '폐기 수량'}
            inputMode="numeric"
            placeholder={unit ? `${isAdjust ? '실제' : '폐기'} 수량 (${unit})` : `${isAdjust ? '실제' : '폐기'} 수량`}
            error={quantityError}
            onChange={() => setQuantityError('')}
            autoFocus
          />
        </div>
        <div className="min-w-64 flex-1">
          <TextField
            name="memo"
            aria-label="메모"
            placeholder={isAdjust ? '메모 (선택, 예: 기초 재고, 실사 결과)' : '메모 (선택, 예: 파손)'}
            maxLength={255}
          />
        </div>
        <Button type="submit" disabled={submitting}>
          {isAdjust ? '조정' : '폐기'}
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

export default StockAdjustForm;
