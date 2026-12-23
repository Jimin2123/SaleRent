import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { parseAmount } from '@/api/rentalContracts';
import AmountField from '@/components/form/AmountField';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

// PURCHASE: 들어온 개수를 더한다, ADJUSTMENT: 실제 수량을 받아 차이만큼 맞춘다, DISPOSAL: 폐기 수량을 뺀다
export type StockChangeMode = 'PURCHASE' | 'ADJUSTMENT' | 'DISPOSAL';

interface StockChangeFormProps {
  productId: string;
  mode: StockChangeMode;
  current: number;
  // 화면에 보일 단위 이름 (예: 개)
  unit: string;
  onDone: () => void;
  onCancel: () => void;
}

// 재고 입고·조정·폐기 입력 줄. 보내기 전에 수량을 확인해 칸 아래에 알려 준다
function StockChangeForm({ productId, mode, current, unit, onDone, onCancel }: StockChangeFormProps) {
  const [quantityError, setQuantityError] = useState('');
  const [priceError, setPriceError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const text = TEXT[mode];

  const validate = (value: number | null) => {
    if (value === null) return mode === 'ADJUSTMENT' ? '0 이상 숫자로 입력하세요' : '1 이상 숫자로 입력하세요';
    if (mode === 'ADJUSTMENT') return value === current ? '지금 수량과 같아요' : '';
    if (value === 0) return '1 이상 입력하세요';
    if (mode === 'PURCHASE') return value > MAX_RECEIPT ? '한 번에 100,000까지 넣을 수 있어요' : '';
    return value > current ? `지금 수량(${current}${unit})보다 많이 폐기할 수 없어요` : '';
  };

  const send = (value: number, unitPrice: number | null, memo: string | undefined) =>
    mode === 'PURCHASE'
      ? api.post(`/stocks/${productId}/receipts`, { quantity: value, unitPrice: unitPrice ?? undefined, memo })
      : api.post(`/stocks/${productId}/adjustments`, {
          reason: mode,
          quantityDelta: mode === 'ADJUSTMENT' ? value - current : -value,
          memo,
        });

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const raw = String(form.get('quantity') ?? '').trim();
    const memo = String(form.get('memo') ?? '').trim();
    const value = /^\d+$/.test(raw) ? Number(raw) : null;

    const unitPrice = parseAmount(String(form.get('unitPrice') ?? ''));

    const message = validate(value);
    const priceMessage = Number.isNaN(unitPrice) ? '0 이상 정수로 입력하세요 (9자리까지)' : '';
    setQuantityError(message);
    setPriceError(priceMessage);
    if (message || priceMessage || value === null) {
      const wrong = message ? 'quantity' : 'unitPrice';
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${wrong}"]`)?.focus();
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await send(value, unitPrice, memo || undefined);
      onDone();
    } catch (err) {
      setError(apiErrorMessage(err, '처리하지 못했습니다. 화면을 새로 고친 뒤 다시 시도하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2 rounded-lg bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">{text.guide}</p>
      <div className="flex flex-wrap items-start gap-2">
        <div className="w-40">
          <TextField
            name="quantity"
            aria-label={text.quantity}
            inputMode="numeric"
            placeholder={`${text.quantity} (${unit})`}
            error={quantityError}
            onChange={() => setQuantityError('')}
            autoFocus
          />
        </div>
        {mode === 'PURCHASE' && (
          <div className="w-56">
            <AmountField
              name="unitPrice"
              aria-label="산 단가"
              placeholder="산 단가 (선택, 부가세 별도)"
              error={priceError}
              onChange={() => setPriceError('')}
            />
          </div>
        )}
        <div className="min-w-64 flex-1">
          <TextField name="memo" aria-label="메모" placeholder={text.memo} maxLength={255} />
        </div>
        <Button type="submit" disabled={submitting}>
          {text.submit}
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

// 한 번에 넣을 수 있는 개수 (API와 같은 규칙)
const MAX_RECEIPT = 100_000;

const TEXT: Record<StockChangeMode, { guide: string; quantity: string; memo: string; submit: string }> = {
  PURCHASE: {
    guide: '입고: 들어온 개수를 넣으면 지금 수량에 더해요. 단가를 넣으면 품목의 최종매입단가가 바뀌어요',
    quantity: '들어온 수량',
    memo: '메모 (선택, 예: 산 곳)',
    submit: '입고',
  },
  ADJUSTMENT: {
    guide: '조정: 실제 수량을 넣으면 차이만큼 맞춰요 (기초 입력도 여기서)',
    quantity: '실제 수량',
    memo: '메모 (선택, 예: 기초 재고, 실사 결과)',
    submit: '조정',
  },
  DISPOSAL: {
    guide: '폐기: 못 쓰게 된 수량을 줄여요',
    quantity: '폐기 수량',
    memo: '메모 (선택, 예: 파손)',
    submit: '폐기',
  },
};

export default StockChangeForm;
