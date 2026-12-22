import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { dateOnly } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { RENTAL_CONTRACT_STATUS_LABEL, type RentalContractList } from '@/api/rentalContracts';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import RentalContractStatusBadge from '@/components/rental-contracts/RentalContractStatusBadge';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import EmptyRow from '@/components/ui/EmptyRow';
import Pagination from '@/components/ui/Pagination';
import { formatWon } from '@/utils/format';

// 검색어·필터·페이지는 주소(?q=&status=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function RentalContractsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;
  const [list, setList] = useState<RentalContractList | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    api
      .get<RentalContractList>('/rental-contracts', {
        params: { q: q || undefined, status: status || undefined, page, size: PAGE_SIZE },
      })
      .then(({ data }) => {
        if (ignore) return;
        setList(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '계약 목록을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [q, status, page]);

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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">계약번호</th>
                  <th className="px-4 py-3">거래처</th>
                  <th className="px-4 py-3">기간</th>
                  <th className="px-4 py-3 text-right">장비</th>
                  <th className="px-4 py-3 text-right">기본 임대료</th>
                  <th className="px-4 py-3">상태</th>
                </tr>
              </thead>
              <tbody>
                {!list ? (
                  <EmptyRow colSpan={6} text="불러오는 중…" />
                ) : list.items.length === 0 ? (
                  <EmptyRow colSpan={6} text={q || status ? '조건에 맞는 계약이 없습니다' : '등록된 계약이 없습니다'} />
                ) : (
                  list.items.map((c) => (
                    // 행 어디를 눌러도 상세로 간다. 키보드는 계약번호 링크로 들어간다
                    <tr
                      key={c.id}
                      onClick={() => navigate(`/rental-contracts/${c.id}`)}
                      className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-medium">
                        <Link
                          to={`/rental-contracts/${c.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          {c.contractNo}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{c.partner.name}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {dateOnly(c.startDate)} ~ {dateOnly(c.endDate)}
                      </td>
                      <td className="px-4 py-3 text-right">{c.itemCount}대</td>
                      <td className="px-4 py-3 text-right">{formatWon(c.monthlyFeeTotal)}</td>
                      <td className="px-4 py-3">
                        <RentalContractStatusBadge contract={c} />
                      </td>
                    </tr>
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
    </div>
  );
}

const PAGE_SIZE = 20;

export default RentalContractsPage;
