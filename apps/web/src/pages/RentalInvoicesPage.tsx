import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { RENTAL_INVOICE_STATUS_LABEL, type RentalInvoiceList } from '@/api/rentalInvoices';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import RentalInvoicesTable from '@/components/rental-invoices/RentalInvoicesTable';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import MonthPicker from '@/components/ui/MonthPicker';
import Pagination from '@/components/ui/Pagination';
import useCurrentMember from '@/hooks/useCurrentMember';
import useFetch from '@/hooks/useFetch';
import { formatWon } from '@/utils/format';
import { monthLabel, monthOf } from '@/utils/month';

// 달·상태·검색어·페이지는 주소(?month=&status=&q=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function RentalInvoicesPage() {
  const [params, setParams] = useSearchParams();
  const month = monthOf(params);
  const status = params.get('status') ?? '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;

  // 바꾼 조건만 반영하고 페이지는 처음으로 돌린다
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ ...changes, page: changes.page ?? '' })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    update({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() });
  };

  return (
    <div className="space-y-4">
      <PageHeader title="청구서" description="기본 임대료와 초과 요금을 거래처별로 모아 청구해요" />

      <div className="flex flex-wrap items-center gap-2">
        <MonthPicker month={month} onChange={(next) => update({ month: next })} />
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          <select
            aria-label="상태"
            value={status}
            onChange={(e) => update({ status: e.target.value })}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
          >
            <option value="">모든 상태</option>
            {Object.entries(RENTAL_INVOICE_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
          <form key={q} onSubmit={handleSearch} role="search" className="flex flex-1 gap-2 sm:w-80">
            <TextField name="q" defaultValue={q} maxLength={100} placeholder="거래처" aria-label="청구서 검색" />
            <Button type="submit" variant="outline">
              검색
            </Button>
          </form>
        </div>
      </div>

      {/* 조건이 바뀌면 고른 거래처를 비운다 */}
      <InvoiceListSection
        key={`${month}|${status}|${q}|${page}`}
        month={month}
        status={status}
        q={q}
        page={page}
        onPage={(p) => update({ page: String(p) })}
      />
    </div>
  );
}

interface InvoiceListSectionProps {
  month: string;
  status: string;
  q: string;
  page: number;
  onPage: (page: number) => void;
}

// 목록과 한 번에 확정하기. 확정은 매니저 이상만 한다
function InvoiceListSection({ month, status, q, page, onPage }: InvoiceListSectionProps) {
  const { isManager } = useCurrentMember();
  const {
    data: list,
    error,
    reload,
  } = useFetch<RentalInvoiceList>(
    '/rental-invoices',
    { month, status, q, page, size: PAGE_SIZE },
    '청구서 목록을 불러오지 못했습니다',
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const confirm = async () => {
    if (!window.confirm(`${selected.length}곳의 ${monthLabel(month)} 청구서를 확정할까요? 확정하면 금액이 고정돼요`)) {
      return;
    }
    setMessage(null);
    setSubmitting(true);
    try {
      await api.post('/rental-invoices/confirm', { month, partnerIds: selected });
      setMessage({ text: `${selected.length}곳을 확정했어요`, error: false });
      setSelected([]);
    } catch (err) {
      setMessage({ text: apiErrorMessage(err, '확정하지 못했습니다. 다시 시도하세요'), error: true });
    } finally {
      setSubmitting(false);
      reload();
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
    <>
      <Card flush>
        <div className="flex min-h-16 flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3 text-sm text-slate-500">
          {isManager && (
            <Button disabled={selected.length === 0 || submitting} onClick={() => void confirm()}>
              {selected.length > 0 ? `${selected.length}곳 확정` : '확정'}
            </Button>
          )}
          {message && (
            <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-red-500' : ''}>
              {message.text}
            </p>
          )}
          {list && list.partnerCount > 0 && (
            <p className="ml-auto">
              {list.partnerCount}곳 중 {list.confirmedCount}곳 확정 · 합계{' '}
              <span className="font-bold text-slate-950">{formatWon(list.totalAmount)}</span> (부가세 포함)
            </p>
          )}
        </div>
        <RentalInvoicesTable
          list={list}
          month={month}
          emptyText={q || status ? '조건에 맞는 청구서가 없습니다' : '이 달에 청구할 장비가 없습니다'}
          selected={isManager ? selected : undefined}
          onSelect={setSelected}
        />
      </Card>
      {list && <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={onPage} />}
    </>
  );
}

const PAGE_SIZE = 50;

export default RentalInvoicesPage;
