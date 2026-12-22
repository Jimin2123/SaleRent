import { PAYMENT_DUE_MONTH_LABEL, type PaymentDueMonth } from '@/api/rentalContracts';
import ChoiceOption from '@/components/form/ChoiceOption';

interface PaymentDueMonthFieldProps {
  // 아직 모르면 undefined (회사 설정을 불러오는 중)
  value: PaymentDueMonth | undefined;
  onChange: (value: PaymentDueMonth) => void;
}

// 결제 기한이 청구하는 달의 결제일인지 다음 달의 결제일인지 고르기
function PaymentDueMonthField({ value, onChange }: PaymentDueMonthFieldProps) {
  return (
    <fieldset>
      <legend className="mb-2 block text-sm leading-none font-medium text-slate-950">결제 기한</legend>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(PAYMENT_DUE_MONTH_LABEL).map(([month, label]) => (
          <ChoiceOption
            key={month}
            type="radio"
            name="paymentDueMonth"
            value={month}
            label={label}
            checked={value === month}
            onChange={() => onChange(month as PaymentDueMonth)}
          />
        ))}
      </div>
      {value && (
        <p className="mt-2 text-sm text-slate-500">
          예: 결제일이 10일인 계약의 11월 청구서는 {value === 'SAME_MONTH' ? '11월 10일' : '12월 10일'}까지예요. 이미
          확정한 청구서의 기한은 바뀌지 않아요
        </p>
      )}
    </fieldset>
  );
}

export default PaymentDueMonthField;
