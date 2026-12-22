import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router';

import { RENTAL_CONTRACT_STATUS_LABEL } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import RentalContractsTable from '@/components/rental-contracts/RentalContractsTable';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import Pagination from '@/components/ui/Pagination';
import useRentalContracts from '@/hooks/useRentalContracts';

// 검색어·필터·페이지는 주소(?q=&status=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function RentalContractsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;
  const { list, error } = useRentalContracts({ q, status, page, size: PAGE_SIZE });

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
      <PageHeader
        title="렌탈 계약"
        description="거래처에 빌려주는 장비와 요금을 계약으로 관리해요"
        actions={<ButtonLink to="/rental-contracts/new">+ 계약 등록</ButtonLink>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="상태"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 상태</option>
          {Object.entries(RENTAL_CONTRACT_STATUS_LABEL).map(([value, label]) => (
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
            placeholder="계약번호 · 거래처 · 관리번호 · 시리얼"
            aria-label="계약 검색"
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
          <RentalContractsTable
            list={list}
            emptyText={q || status ? '조건에 맞는 계약이 없습니다' : '등록된 계약이 없습니다'}
          />
        </Card>
      )}

      {list && (
        <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={(p) => update({ page: String(p) })} />
      )}
    </div>
  );
}

const PAGE_SIZE = 20;

export default RentalContractsPage;
