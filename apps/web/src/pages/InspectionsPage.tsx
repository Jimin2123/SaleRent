import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import type { DueInspection, DueInspectionList, InspectionRecord } from '@/api/inspections';
import TextField from '@/components/form/TextField';
import DueInspectionsTable from '@/components/inspections/DueInspectionsTable';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';
import useListParams from '@/hooks/useListParams';
import useMembers from '@/hooks/useMembers';

// 정기점검하러 갈 곳. 조건은 주소(?managerMemberId=&q=&page=)에 둔다
function InspectionsPage() {
  const { params, q, page, update } = useListParams();
  const managerMemberId = params.get('managerMemberId') ?? '';
  const members = useMembers();
  // 방금 기록한 점검. 고쳤으면 만들어진 AS로, 못 고친 고장이 있으면 새 AS 접수로 이어 간다
  const [recorded, setRecorded] = useState<
    (Pick<InspectionRecord, 'serviceRequest'> & Pick<DueInspection, 'partner'>) | null
  >(null);
  const {
    data: list,
    error,
    reload,
  } = useFetch<DueInspectionList>(
    '/inspections/due',
    { managerMemberId, q, page, size: PAGE_SIZE },
    '점검할 곳을 불러오지 못했습니다',
  );

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    update({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() });
  };

  return (
    <div className="space-y-4">
      <PageHeader title="정기점검" description="점검 주기가 있는 계약이 갈 날짜가 빠른 순으로 보여요" />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="담당 직원"
          value={managerMemberId}
          onChange={(e) => update({ managerMemberId: e.target.value })}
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
            placeholder="거래처 · 계약번호"
            aria-label="정기점검 검색"
          />
          <Button type="submit" variant="outline">
            검색
          </Button>
        </form>
      </div>

      {recorded && (
        <p role="status" className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-950">
          {recorded.partner.name} 점검을 기록했어요.{' '}
          {recorded.serviceRequest ? (
            <>
              고친 것은{' '}
              <Link to={`/service-requests/${recorded.serviceRequest.id}`} className="text-indigo-600 hover:underline">
                완료한 AS
              </Link>
              로 남겼어요
            </>
          ) : (
            <>
              못 고친 고장이 있으면{' '}
              <Link
                to={`/service-requests/new?partnerId=${recorded.partner.id}`}
                className="text-indigo-600 hover:underline"
              >
                AS를 접수
              </Link>
              하세요
            </>
          )}
        </p>
      )}

      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : (
        <Card flush>
          <DueInspectionsTable
            list={list}
            emptyText={
              q || managerMemberId
                ? '조건에 맞는 곳이 없습니다'
                : '점검할 곳이 없습니다. 계약에서 점검 주기를 정하면 여기에 보여요'
            }
            onRecorded={({ partner }, { serviceRequest }) => {
              setRecorded({ partner, serviceRequest });
              reload();
            }}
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

export default InspectionsPage;
