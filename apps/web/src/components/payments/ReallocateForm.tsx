import { useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import {
  allocatableDocuments,
  allocatedDocument,
  readAllocations,
  type AllocationValues,
  type Payment,
  type ReceivableDetail,
} from '@/api/payments';
import AllocationFields from '@/components/payments/AllocationFields';
import Button from '@/components/ui/Button';
import useFetch from '@/hooks/useFetch';
import { formatWon } from '@/utils/format';

interface ReallocateFormProps {
  payment: Payment;
  onDone: () => void;
  onCancel: () => void;
}

// 이미 기록한 입금을 쓸 곳 바꾸기. 남은 돈을 나중에 쓸 때도 이것으로 한다
function ReallocateForm({ payment, onDone, onCancel }: ReallocateFormProps) {
  const { data, error, reload } = useFetch<ReceivableDetail>(
    `/receivables/${payment.partner.id}`,
    {},
    '거래처의 받을 돈을 불러오지 못했습니다',
  );
  const [values, setValues] = useState<AllocationValues>(() =>
    Object.fromEntries(
      payment.allocations.map((allocation) => [
        allocatedDocument(allocation).id,
        allocation.amount.toLocaleString('ko-KR'),
      ]),
    ),
  );
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const documents = data ? allocatableDocuments(payment, data) : [];
  const result = readAllocations(payment.amount, documents, values);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!result.isValid) return;
    setRequestError('');
    setSubmitting(true);
    try {
      await api.put(`/payments/${payment.id}/allocations`, { allocations: result.allocations });
      onDone();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
      setSubmitting(false);
      reload();
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      aria-label="쓴 곳 바꾸기"
      className="space-y-4 border-b border-slate-200 p-5"
    >
      <p className="text-sm font-semibold text-slate-950">
        {payment.partner.name}에게 {payment.receivedOn.slice(0, 10)}에 받은 {formatWon(payment.amount)}을 쓸 곳
      </p>
      {!data && !error && <p className="text-sm text-slate-500">불러오는 중…</p>}
      {data &&
        (documents.length > 0 ? (
          <AllocationFields documents={documents} values={values} result={result} onChange={setValues} />
        ) : (
          <p className="text-sm text-slate-500">
            받을 돈이 없어요. 다음 청구서를 확정하거나 판매, AS를 한 뒤에 쓸 수 있어요
          </p>
        ))}
      {(error || requestError) && (
        <p role="alert" className="text-sm text-red-500">
          {error || requestError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          닫기
        </Button>
        <Button type="submit" disabled={submitting || documents.length === 0}>
          저장
        </Button>
      </div>
    </form>
  );
}

export default ReallocateForm;
