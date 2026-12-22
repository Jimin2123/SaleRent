import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { paidLabel, type RentalInvoiceDetail } from '@/api/rentalInvoices';
import PageHeader from '@/components/layout/PageHeader';
import InvoiceContractTable from '@/components/rental-invoices/InvoiceContractTable';
import RentalInvoiceStatusBadge from '@/components/rental-invoices/RentalInvoiceStatusBadge';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import InfoList from '@/components/ui/InfoList';
import MonthPicker from '@/components/ui/MonthPicker';
import useCurrentMember from '@/hooks/useCurrentMember';
import useFetch from '@/hooks/useFetch';
import { formatWon } from '@/utils/format';
import { monthLabel, monthOf } from '@/utils/month';

// 거래처 한 곳의 월 청구서. 확정과 확정 취소는 매니저 이상만
function InvoiceDetail({ partnerId, month }: { partnerId: string; month: string }) {
  const { isManager } = useCurrentMember();
  const [, setParams] = useSearchParams();
  const {
    data: invoice,
    error,
    reload,
  } = useFetch<RentalInvoiceDetail>(`/rental-invoices/${partnerId}`, { month }, '청구서를 불러오지 못했습니다');
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isConfirmed = invoice?.status === 'CONFIRMED';

  const submit = async (question: string, request: () => Promise<unknown>) => {
    if (!window.confirm(question)) return;
    setRequestError('');
    setSubmitting(true);
    try {
      await request();
    } catch (err) {
      setRequestError(apiErrorMessage(err, '처리하지 못했습니다. 다시 시도하세요'));
    } finally {
      setSubmitting(false);
      reload();
    }
  };
  const confirm = () =>
    submit(`${monthLabel(month)} 청구서를 확정할까요? 확정하면 금액이 고정돼요`, () =>
      api.post('/rental-invoices/confirm', { month, partnerIds: [partnerId] }),
    );
  const cancel = () =>
    submit(`${monthLabel(month)} 확정을 취소할까요? 지금의 계약과 검침으로 다시 계산해요`, () =>
      api.post(`/rental-invoices/${partnerId}/cancel`, { month }),
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title={invoice ? `${invoice.partner.name} 청구서` : '청구서'}
        actions={
          <>
            <ButtonLink to={`/rental-invoices?month=${month}`} variant="outline">
              목록
            </ButtonLink>
            {invoice && isManager && isConfirmed && (
              <Button variant="outline" disabled={submitting || invoice.paidAmount > 0} onClick={() => void cancel()}>
                확정 취소
              </Button>
            )}
            {invoice && isConfirmed && invoice.paidAmount < invoice.totalAmount && (
              <ButtonLink to={`/payments/new?partnerId=${partnerId}`}>입금 기록</ButtonLink>
            )}
            {invoice && isManager && !isConfirmed && (
              <Button disabled={submitting || invoice.missing.length > 0} onClick={() => void confirm()}>
                확정
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <MonthPicker month={month} onChange={(next) => setParams({ month: next })} />
        {invoice && (
          <RentalInvoiceStatusBadge
            status={invoice.status}
            paid={paidLabel(invoice)}
            missingCount={new Set(invoice.missing.map((reading) => reading.itemId)).size}
          />
        )}
      </div>

      {(error || requestError) && (
        <p role="alert" className="text-sm text-red-500">
          {error || requestError}
        </p>
      )}
      {!invoice && !error && <p className="text-sm text-slate-500">불러오는 중…</p>}

      {invoice && (
        <>
          {invoice.missing.length > 0 && (
            <div className="space-y-2 rounded-lg bg-amber-50 p-4 text-sm text-slate-950">
              <p className="font-semibold">검침이 빠져서 아직 확정할 수 없어요. 초과 요금은 빼고 계산했어요</p>
              <ul className="space-y-1">
                {invoice.missing.map((reading) => (
                  <li key={reading.itemId + reading.month}>
                    <Link
                      to={`/meter-readings?month=${reading.month}&q=${encodeURIComponent(reading.assetNo)}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {reading.assetNo} {monthLabel(reading.month)} 검침하기
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {isManager && invoice.paidAmount > 0 && (
            <p className="text-sm text-slate-500">
              입금이 기록되어 확정을 취소할 수 없어요. 고쳐야 하면{' '}
              <Link to="/payments?tab=history" className="text-indigo-600 hover:underline">
                입금 내역
              </Link>
              에서 입금을 먼저 취소하세요
            </p>
          )}
          <Card title="청구 금액">
            <InfoList
              items={[
                ['공급가액', formatWon(invoice.supplyAmount)],
                ['부가세', formatWon(invoice.vatAmount)],
                [
                  '합계',
                  <span key="total" className="text-base font-bold">
                    {formatWon(invoice.totalAmount)}
                  </span>,
                ],
                ['결제 기한', invoice.dueDate.slice(0, 10)],
                ...(isConfirmed
                  ? ([
                      ['받은 금액', formatWon(invoice.paidAmount)],
                      ['남은 금액', formatWon(invoice.totalAmount - invoice.paidAmount)],
                    ] as [string, string][])
                  : []),
                [
                  '확정한 날',
                  invoice.confirmedAt
                    ? new Date(invoice.confirmedAt).toLocaleDateString('ko-KR')
                    : '확정 전이라 계약과 검침이 바뀌면 금액도 바뀌어요',
                ],
              ]}
            />
          </Card>
          {invoice.contracts.map((contract) => (
            <Card
              key={contract.id}
              title={contract.contractNo}
              flush
              actions={
                <Link
                  to={`/rental-contracts/${contract.id}`}
                  aria-label={`${contract.contractNo} 계약 보기`}
                  className="text-sm font-medium text-slate-500 hover:text-indigo-600"
                >
                  계약 보기
                </Link>
              }
            >
              <InvoiceContractTable contract={contract} month={month} />
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

// 달을 옮기면 앞 달의 오류 문구를 지우고 새로 시작한다
function RentalInvoiceDetailPage() {
  const { partnerId = '' } = useParams();
  const [params] = useSearchParams();
  const month = monthOf(params);
  return <InvoiceDetail key={`${partnerId}|${month}`} partnerId={partnerId} month={month} />;
}

export default RentalInvoiceDetailPage;
