import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  fillInOrder,
  readAllocations,
  unpaidDocuments,
  type AllocationValues,
  type ReceivableDetail,
} from '@/api/payments';
import { parseAmount, today } from '@/api/rentalContracts';
import AmountField from '@/components/form/AmountField';
import FormSection from '@/components/form/FormSection';
import TextField from '@/components/form/TextField';
import AllocationFields from '@/components/payments/AllocationFields';
import PaymentMethodFields from '@/components/payments/PaymentMethodFields';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';
import usePaymentMethod from '@/hooks/usePaymentMethod';
import { formatWon } from '@/utils/format';

interface PaymentFormProps {
  receivable: ReceivableDetail;
  // 다른 거래처를 고른다
  onChangePartner: () => void;
  // 그사이 남은 금액이 바뀌었으면 다시 불러온다
  onStale: () => void;
}

// 거래처 한 곳의 입금 기록. 금액을 넣으면 결제 기한이 빠른 것부터 채워 보여 주고, 칸을 고치면 그때부터 고친 값을 쓴다
function PaymentForm({ receivable, onChangePartner, onStale }: PaymentFormProps) {
  const { partner } = receivable;
  const documents = unpaidDocuments(receivable);
  const navigate = useNavigate();
  const [amountText, setAmountText] = useState('');
  const payment = usePaymentMethod();
  // 직접 고친 금액. null이면 기한이 빠른 순으로 채운 값을 쓴다
  const [edited, setEdited] = useState<AllocationValues | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const amount = parseAmount(amountText) || 0;
  const values = edited ?? fillInOrder(amount, documents);
  const result = readAllocations(amount, documents, values);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const receivedOn = String(form.get('receivedOn') ?? '');
    const found: Record<string, string> = {};
    if (!receivedOn) found.receivedOn = '날짜를 입력하세요';
    else if (receivedOn > today()) found.receivedOn = '오늘까지의 날짜만 넣을 수 있어요';
    if (amount === 0) found.amount = '1 이상 정수로 입력하세요 (9자리까지)';
    setErrors(found);
    const [first] = Object.keys(found);
    if (first) e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    if (first || !result.isValid) return;

    setRequestError('');
    setSubmitting(true);
    try {
      await api.post('/payments', {
        partnerId: partner.id,
        receivedOn,
        amount,
        method: payment.method,
        bankAccountId: payment.bankAccountId || null,
        memo: String(form.get('memo') ?? '').trim() || null,
        allocations: result.allocations,
      });
      navigate(`/payments?tab=history&month=${receivedOn.slice(0, 7)}`);
    } catch (err) {
      setRequestError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
      setSubmitting(false);
      onStale();
    }
  };

  return (
    <Card>
      <form onSubmit={(e) => void handleSubmit(e)} noValidate aria-label="입금 기록">
        <FormSection title="거래처" description="돈을 보낸 거래처예요">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm">
            <div>
              <p className="font-semibold text-slate-950">{partner.name}</p>
              <p className="text-slate-500">
                받을 돈 {formatWon(receivable.unpaidAmount)}
                {receivable.unusedAmount > 0 && ` · 쓰지 않은 돈 ${formatWon(receivable.unusedAmount)}`}
              </p>
            </div>
            <TextButton onClick={onChangePartner}>거래처 바꾸기</TextButton>
          </div>
        </FormSection>

        <FormSection title="받은 돈" description="입금 계좌는 설정에서 등록해요">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="받은 날"
              required
              type="date"
              name="receivedOn"
              defaultValue={today()}
              max={today()}
              error={errors.receivedOn}
            />
            <AmountField
              label="금액 (원)"
              required
              name="amount"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              error={errors.amount}
              placeholder="110,000"
            />
            <PaymentMethodFields payment={payment} />
          </div>
          <TextField label="메모" name="memo" maxLength={255} placeholder="선택, 예: 대표 개인 이름으로 입금" />
        </FormSection>

        <FormSection
          title="쓸 곳"
          description="결제 기한이 빠른 청구서와 판매, AS부터 채워요. 거래처가 다른 것을 냈다고 하면 금액을 바꾸세요"
        >
          {documents.length === 0 ? (
            <p className="text-sm text-slate-500">받을 돈이 없어요. 받은 돈은 거래처에 남겨 두고 나중에 쓸 수 있어요</p>
          ) : (
            <>
              <AllocationFields documents={documents} values={values} result={result} onChange={setEdited} />
              {edited && (
                <div className="text-right">
                  <TextButton onClick={() => setEdited(null)}>기한이 빠른 순으로 다시 채우기</TextButton>
                </div>
              )}
            </>
          )}
        </FormSection>

        {requestError && (
          <p role="alert" className="pt-4 text-sm text-red-500">
            {requestError}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-6">
          <ButtonLink to="/payments" variant="outline">
            취소
          </ButtonLink>
          <Button type="submit" disabled={submitting}>
            저장
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default PaymentForm;
