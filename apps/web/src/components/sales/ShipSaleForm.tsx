import { useState, type FormEvent } from 'react';

import { today } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface ShipSaleFormProps {
  // 판매일 (YYYY-MM-DD). 이보다 먼저 출고할 수 없다
  soldOn: string;
  disabled: boolean;
  onShip: (shippedOn: string) => void;
}

// 출고 전인 판매를 출고 처리한다
function ShipSaleForm({ soldOn, disabled, onShip }: ShipSaleFormProps) {
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const shippedOn = String(new FormData(e.currentTarget).get('shippedOn') ?? '');
    const isValid = shippedOn >= soldOn && shippedOn <= today();
    setError(isValid ? '' : '판매일부터 오늘까지의 날짜를 넣으세요');
    if (isValid) onShip(shippedOn);
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="출고 처리" className="space-y-3">
      <p className="text-sm text-slate-500">출고 처리하면 재고가 줄고 장비는 판매완료가 돼요</p>
      <div className="flex items-start gap-2">
        <div className="w-48">
          <TextField
            type="date"
            name="shippedOn"
            aria-label="출고일"
            defaultValue={today()}
            min={soldOn}
            max={today()}
            error={error}
          />
        </div>
        <Button type="submit" disabled={disabled}>
          출고 처리
        </Button>
      </div>
    </form>
  );
}

export default ShipSaleForm;
