import type { FormEvent } from 'react';

import { SALE_STATUS_LABEL, type SaleList } from '@/api/sales';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import SalesTable from '@/components/sales/SalesTable';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';
import useListParams from '@/hooks/useListParams';

// 최근 판매부터 보여 준다. 조건은 주소(?status=&q=&page=)에 둔다
function SalesPage() {
  const { params, q, page, update } = useListParams();
  const status = params.get('status') ?? '';
  const { data: list, error } = useFetch<SaleList>(
    '/sales',
    { status, q, page, size: PAGE_SIZE },
    '판매 목록을 불러오지 못했습니다',
  );

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    update({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="판매"
        description="등록하면 재고와 장비 상태, 받을 돈이 함께 바뀌어요"
        actions={<ButtonLink to="/sales/new">+ 판매 등록</ButtonLink>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="상태"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 상태</option>
          {Object.entries(SALE_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
        <form key={q} onSubmit={handleSearch} role="search" className="ml-auto flex w-full gap-2 sm:w-96">
          <TextField
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="판매번호 · 거래처 · 품목 · 관리번호"
            aria-label="판매 검색"
          />
          <Button type="submit" variant="outline">
            검색
          </Button>
        </form>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        <Card flush>
          <SalesTable list={list} emptyText={q || status ? '조건에 맞는 판매가 없습니다' : '등록한 판매가 없습니다'} />
        </Card>
      )}

      {list && (
        <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={(p) => update({ page: String(p) })} />
      )}
    </div>
  );
}

const PAGE_SIZE = 20;

export default SalesPage;
