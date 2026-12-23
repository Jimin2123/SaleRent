import { PAYMENT_METHOD_LABEL, type PaymentMethod } from '@/api/partners';
import type usePaymentMethod from '@/hooks/usePaymentMethod';

interface PaymentMethodFieldsProps {
  payment: ReturnType<typeof usePaymentMethod>;
  // 계좌를 남기지 않는 판매면 숨긴다
  hideAccount?: boolean;
}

// 결제 수단과 받은 계좌 고르기
function PaymentMethodFields({ payment, hideAccount = false }: PaymentMethodFieldsProps) {
  return (
    <>
      <label className="block space-y-2">
        <span className="block text-sm leading-none font-medium text-slate-950">결제 수단</span>
        <select
          value={payment.method}
          onChange={(e) => payment.setMethod(e.target.value as PaymentMethod)}
          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!hideAccount && (
        <label className="block space-y-2">
          <span className="block text-sm leading-none font-medium text-slate-950">받은 계좌</span>
          <select
            value={payment.bankAccountId}
            onChange={(e) => payment.setPickedAccount(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
          >
            <option value="">선택 안 함</option>
            {payment.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {[account.bankName, account.accountNumber, account.alias && `(${account.alias})`]
                  .filter(Boolean)
                  .join(' ')}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

export default PaymentMethodFields;
