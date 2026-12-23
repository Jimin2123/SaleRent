import type { FormEvent } from 'react';

import { SERVICE_REQUEST_STATUS_LABEL, type ServiceRequestList } from '@/api/serviceRequests';
import TextField from '@/components/form/TextField';
import PageHeader from '@/components/layout/PageHeader';
import ServiceRequestsTable from '@/components/service-requests/ServiceRequestsTable';
import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import Card from '@/components/ui/Card';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';
import useListParams from '@/hooks/useListParams';
import useMembers from '@/hooks/useMembers';

// 처음에는 끝나지 않은 AS만 보여 준다. 조건은 주소(?status=&assigneeMemberId=&q=&page=)에 둔다
function ServiceRequestsPage() {
  const { params, q, page, update } = useListParams();
  const status = params.get('status') ?? UNFINISHED;
  const assigneeMemberId = params.get('assigneeMemberId') ?? '';
  const members = useMembers();
  const { data: list, error } = useFetch<ServiceRequestList>(
    '/service-requests',
    { status: status === ALL ? '' : status, assigneeMemberId, q, page, size: PAGE_SIZE },
    'AS 목록을 불러오지 못했습니다',
  );

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    update({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="AS"
        description="고장 접수부터 방문, 완료까지 한곳에서 관리해요"
        actions={<ButtonLink to="/service-requests/new">+ AS 접수</ButtonLink>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="상태"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value={UNFINISHED}>끝나지 않음</option>
          {Object.entries(SERVICE_REQUEST_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <option value={ALL}>모든 상태</option>
        </select>
        <select
          aria-label="담당 직원"
          value={assigneeMemberId}
          onChange={(e) => update({ assigneeMemberId: e.target.value })}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
        >
          <option value="">모든 담당</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        {/* key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다 */}
        <form key={q} onSubmit={handleSearch} role="search" className="ml-auto flex w-full gap-2 sm:w-96">
          <TextField
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="거래처 · 관리번호 · 시리얼 · 증상"
            aria-label="AS 검색"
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
          <ServiceRequestsTable
            list={list}
            emptyText={
              q || assigneeMemberId || status !== UNFINISHED ? '조건에 맞는 AS가 없습니다' : '끝나지 않은 AS가 없습니다'
            }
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
// 접수와 진행 중을 함께
const UNFINISHED = 'UNFINISHED';
// 주소에 상태가 없으면 끝나지 않은 것만 보여서, 모두 보기는 따로 적는다
const ALL = 'ALL';

export default ServiceRequestsPage;
