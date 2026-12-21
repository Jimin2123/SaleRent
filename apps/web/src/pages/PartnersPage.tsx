import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { managerName, PARTNER_STATUS_LABEL, type PartnerList } from '@/api/partners';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import PartnerStatusBadge from '@/components/partners/PartnerStatusBadge';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import useCurrentMember from '@/hooks/useCurrentMember';
import useMembers from '@/hooks/useMembers';
import { formatBusinessRegistrationNo } from '@/utils/format';

// 검색어·필터·페이지는 주소(?q=&role=&status=&manager=&page=)에 둬서 새로고침·뒤로 가기에도 유지된다
function PartnersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const role = params.get('role') ?? '';
  const status = params.get('status') ?? '';
  const manager = params.get('manager') ?? '';
  const members = useMembers();
  const me = useCurrentMember();
  const page = Number(params.get('page')) || 1;
  const [list, setList] = useState<PartnerList | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    api
      .get<PartnerList>('/partners', {
        params: {
          q: q || undefined,
          role: role || undefined,
          status: status || undefined,
          managerMemberId: manager || undefined,
          page,
          size: PAGE_SIZE,
        },
      })
      .then(({ data }) => {
        if (ignore) return;
        setList(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '거래처 목록을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [q, role, status, manager, page]);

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

  const lastPage = list ? Math.max(1, Math.ceil(list.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="거래처"
        description="매입·매출 거래처를 등록하고 찾아요"
        actions={<ButtonLink to="/partners/new">+ 거래처 등록</ButtonLink>}
      />

      {/* 필터와 검색을 한 줄에 같은 높이(40px)로 둔다. 좁은 화면에서는 검색이 다음 줄로 내려간다 */}
      <div className="flex flex-wrap items-center gap-2">
        {ROLE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={role === tab.value}
            onClick={() => update({ role: tab.value })}
            className="h-10 rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-500 hover:bg-slate-100 aria-pressed:border-indigo-500 aria-pressed:bg-indigo-50 aria-pressed:text-indigo-600"
          >
            {tab.label}
          </button>
        ))}
        <select
          aria-label="상태"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 상태</option>
          {Object.entries(PARTNER_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="담당 직원"
          value={manager}
          onChange={(e) => update({ manager: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 담당 직원</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.userId === me.userId ? `${m.name} (내 담당)` : m.name}
            </option>
          ))}
        </select>
        {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
        <form key={q} onSubmit={handleSearch} role="search" className="ml-auto flex w-full gap-2 sm:w-96">
          <TextField name="q" defaultValue={q} placeholder="이름 · 사업자번호 · 전화" aria-label="거래처 검색" />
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
                  <th className="px-4 py-3">거래처명</th>
                  <th className="px-4 py-3">구분</th>
                  <th className="px-4 py-3">종류</th>
                  <th className="px-4 py-3">사업자번호</th>
                  <th className="px-4 py-3">전화번호</th>
                  <th className="px-4 py-3">담당 직원</th>
                  <th className="px-4 py-3">상태</th>
                </tr>
              </thead>
              <tbody>
                {!list ? (
                  <EmptyRow text="불러오는 중…" />
                ) : list.items.length === 0 ? (
                  <EmptyRow
                    text={q || role || status || manager ? '조건에 맞는 거래처가 없습니다' : '등록된 거래처가 없습니다'}
                  />
                ) : (
                  list.items.map((p) => (
                    // 행 어디를 눌러도 상세로 간다. 키보드는 이름 링크로 들어간다
                    <tr
                      key={p.id}
                      onClick={() => navigate(`/partners/${p.id}`)}
                      className="cursor-pointer border-b border-slate-100 text-slate-950 last:border-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-medium">
                        <Link to={`/partners/${p.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                          {p.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{p.partyType === 'BUSINESS' ? '사업자' : '개인'}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {[p.isCustomer && '매출', p.isSupplier && '매입'].filter(Boolean).join(' · ')}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {p.businessRegistrationNo ? formatBusinessRegistrationNo(p.businessRegistrationNo) : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{p.phone ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {p.managerMember ? managerName(p.managerMember) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <PartnerStatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {list && list.total > PAGE_SIZE && (
        <nav aria-label="페이지" className="flex items-center justify-center gap-3 text-sm text-slate-500">
          <Button variant="outline" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
            이전
          </Button>
          <span>
            {page} / {lastPage}
          </span>
          <Button variant="outline" disabled={page >= lastPage} onClick={() => update({ page: String(page + 1) })}>
            다음
          </Button>
        </nav>
      )}
    </div>
  );
}

const PAGE_SIZE = 20;

const ROLE_TABS = [
  { value: '', label: '전체' },
  { value: 'CUSTOMER', label: '매출거래처' },
  { value: 'SUPPLIER', label: '매입거래처' },
];

function EmptyRow({ text }: { text: string }) {
  return (
    <tr>
      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
        {text}
      </td>
    </tr>
  );
}

export default PartnersPage;
