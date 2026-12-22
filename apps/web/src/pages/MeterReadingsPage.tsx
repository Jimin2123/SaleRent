import { useEffect, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

import type { MeterReadingList } from '@/api/meterReadings';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import MeterReadingsForm from '@/components/meter-readings/MeterReadingsForm';
import Button from '@/components/ui/Button';
import MonthPicker from '@/components/ui/MonthPicker';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';
import { monthOf } from '@/utils/month';

// 달·검침 여부·검색어·페이지는 주소(?month=&status=&q=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function MeterReadingsPage() {
  const [params, setParams] = useSearchParams();
  const month = monthOf(params);
  const status = params.get('status') ?? '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;
  const {
    data: list,
    error,
    reload,
  } = useFetch<MeterReadingList>(
    '/meter-readings',
    { month, status, q, page, size: PAGE_SIZE },
    '검침 목록을 불러오지 못했습니다',
  );

  // 바꾼 조건만 반영하고 페이지는 처음으로 돌린다
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ ...changes, page: changes.page ?? '' })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };

  // 검침 전 장비만 볼 때 마지막 페이지를 모두 저장하면 그 페이지가 없어지므로 처음으로 돌아간다
  const isPastEnd = list !== null && list.items.length === 0 && page > 1;
  useEffect(() => {
    if (!isPastEnd) return;
    setParams(
      (current) => {
        current.delete('page');
        return current;
      },
      { replace: true },
    );
  }, [isPastEnd, setParams]);

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    update({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() });
  };

  return (
    <div className="space-y-4">
      <PageHeader title="검침" description="달마다 장비의 카운터를 넣으면 사용 매수를 계산해요" />

      <div className="flex flex-wrap items-center gap-2">
        <MonthPicker month={month} onChange={(next) => update({ month: next })} />
        {list && list.targetCount > 0 && (
          <p className="px-2 text-sm text-slate-500">
            {list.targetCount}대 중 {list.readCount}대 검침
          </p>
        )}
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          <select
            aria-label="검침 여부"
            value={status}
            onChange={(e) => update({ status: e.target.value })}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
          >
            <option value="">모든 장비</option>
            <option value="UNREAD">검침 전</option>
            <option value="READ">검침함</option>
          </select>
          {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
          <form key={q} onSubmit={handleSearch} role="search" className="flex flex-1 gap-2 sm:w-96">
            <TextField
              name="q"
              defaultValue={q}
              maxLength={100}
              placeholder="계약번호 · 거래처 · 관리번호 · 시리얼"
              aria-label="검침 검색"
            />
            <Button type="submit" variant="outline">
              검색
            </Button>
          </form>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        // 조건이 바뀌면 입력하던 값과 검침일을 새로 시작한다
        <MeterReadingsForm
          key={`${month}|${status}|${q}|${page}`}
          month={month}
          list={list}
          emptyText={
            status === 'UNREAD' && !q
              ? '검침하지 않은 장비가 없습니다'
              : q || status
                ? '조건에 맞는 장비가 없습니다'
                : '이 달에 검침할 장비가 없습니다'
          }
          onChanged={reload}
        />
      )}

      {list && (
        <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={(p) => update({ page: String(p) })} />
      )}
    </div>
  );
}

const PAGE_SIZE = 50;

export default MeterReadingsPage;
