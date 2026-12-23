import { useState, type ReactNode } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { PAYMENT_METHOD_LABEL } from '@/api/partners';
import { allocatedDocument, type Payment, type PaymentList } from '@/api/payments';
import PartnerSearchForm from '@/components/payments/PartnerSearchForm';
import ReallocateForm from '@/components/payments/ReallocateForm';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import MonthPicker from '@/components/ui/MonthPicker';
import Pagination from '@/components/ui/Pagination';
import TextButton from '@/components/ui/TextButton';
import useCurrentMember from '@/hooks/useCurrentMember';
import useFetch from '@/hooks/useFetch';
import useListParams from '@/hooks/useListParams';
import { formatWon } from '@/utils/format';
import { monthOf } from '@/utils/month';

// 받은 달별 입금 내역. 잘못 기록한 입금은 고치지 않고 취소한다. 취소는 매니저 이상 (API도 막는다)
function PaymentHistoryPanel() {
  const { isManager } = useCurrentMember();
  const { params, q, page, update } = useListParams();
  const month = monthOf(params);
  const {
    data: list,
    error,
    reload,
  } = useFetch<PaymentList>('/payments', { month, q, page, size: PAGE_SIZE }, '입금 내역을 불러오지 못했습니다');
  // 쓴 곳을 바꾸는 입금의 id
  const [editing, setEditing] = useState<string | null>(null);
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const editingPayment = list?.items.find((payment) => payment.id === editing && !payment.canceledAt);

  const cancel = async (payment: Payment) => {
    const question = `${payment.partner.name}의 입금 ${formatWon(payment.amount)}을 취소할까요? 청구서와 판매, AS에 쓴 돈이 되돌아가고, 취소한 입금은 다시 살릴 수 없어요`;
    if (!window.confirm(question)) return;
    setRequestError('');
    setSubmitting(true);
    try {
      await api.post(`/payments/${payment.id}/cancel`);
    } catch (err) {
      setRequestError(apiErrorMessage(err, '취소하지 못했습니다. 다시 시도하세요'));
    } finally {
      setSubmitting(false);
      reload();
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <MonthPicker month={month} onChange={(next) => update({ month: next })} />
        <div className="flex w-full sm:ml-auto sm:w-auto">
          <PartnerSearchForm label="입금 검색" q={q} onSearch={(next) => update({ q: next })} />
        </div>
      </div>
      {(error || requestError) && (
        <p role="alert" className="text-sm text-red-500">
          {error || requestError}
        </p>
      )}
      {!error && (
        <Card flush>
          {editingPayment && (
            <ReallocateForm
              key={editingPayment.id}
              payment={editingPayment}
              onCancel={() => setEditing(null)}
              onDone={() => {
                setEditing(null);
                reload();
              }}
            />
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-500">
                <tr>
                  <th className="px-4 py-3">받은 날</th>
                  <th className="px-4 py-3">거래처</th>
                  <th className="px-4 py-3 text-right">금액</th>
                  <th className="px-4 py-3">받은 방법</th>
                  <th className="px-4 py-3">쓴 곳</th>
                  <th className="px-4 py-3">기록한 직원</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">관리</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {!list || list.items.length === 0 ? (
                  <EmptyRow
                    colSpan={7}
                    text={!list ? '불러오는 중…' : q ? '조건에 맞는 입금이 없습니다' : '이 달에 받은 돈이 없습니다'}
                  />
                ) : (
                  list.items.map((payment) => (
                    <PaymentRow
                      key={payment.id}
                      payment={payment}
                      actions={
                        <>
                          <TextButton
                            onClick={() => setEditing(payment.id)}
                            aria-label={`${payment.partner.name} ${formatWon(payment.amount)} 쓴 곳 바꾸기`}
                          >
                            쓴 곳 바꾸기
                          </TextButton>
                          {isManager && (
                            <TextButton
                              onClick={() => void cancel(payment)}
                              disabled={submitting}
                              aria-label={`${payment.partner.name} ${formatWon(payment.amount)} 입금 취소`}
                            >
                              취소
                            </TextButton>
                          )}
                        </>
                      }
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {list && (
        <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={(p) => update({ page: String(p) })} />
      )}
    </>
  );
}

// 취소한 입금은 흐리게 보여 주고 버튼을 숨긴다
function PaymentRow({ payment, actions }: { payment: Payment; actions: ReactNode }) {
  const { bankAccount, canceledAt, canceledByMember } = payment;
  return (
    <tr
      className={`border-b border-slate-100 align-top last:border-0 ${canceledAt ? 'text-slate-400' : 'text-slate-950'}`}
    >
      <td className="px-4 py-3 whitespace-nowrap tabular-nums">{payment.receivedOn.slice(0, 10)}</td>
      <td className="px-4 py-3">
        <p className="font-medium">{payment.partner.name}</p>
        {payment.memo && <p className="text-slate-500">{payment.memo}</p>}
      </td>
      <td className={`px-4 py-3 text-right font-medium tabular-nums ${canceledAt ? 'line-through' : ''}`}>
        {formatWon(payment.amount)}
      </td>
      <td className="px-4 py-3">
        <p>{PAYMENT_METHOD_LABEL[payment.method]}</p>
        {bankAccount && (
          <p className="text-slate-500">
            {bankAccount.alias || `${bankAccount.bankName} ${bankAccount.accountNumber}`}
          </p>
        )}
      </td>
      <td className="px-4 py-3 tabular-nums">
        {canceledAt ? (
          <p>
            {new Date(canceledAt).toLocaleDateString('ko-KR')} {canceledByMember?.user.name} 취소
          </p>
        ) : (
          <>
            {payment.allocations.map((allocation) => {
              const { id, label } = allocatedDocument(allocation);
              return (
                <p key={id}>
                  {label} {formatWon(allocation.amount)}
                </p>
              );
            })}
            {payment.unusedAmount > 0 && <p className="text-amber-700">남은 돈 {formatWon(payment.unusedAmount)}</p>}
          </>
        )}
      </td>
      <td className="px-4 py-3">{payment.actorMember.user.name}</td>
      <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">{!canceledAt && actions}</td>
    </tr>
  );
}

const PAGE_SIZE = 50;

export default PaymentHistoryPanel;
