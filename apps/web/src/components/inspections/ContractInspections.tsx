import { useState } from 'react';
import { Link } from 'react-router';

import { dateOnly } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { DueInspectionList, InspectionList } from '@/api/inspections';
import { partsLabel } from '@/api/serviceRequests';
import InspectionForm from '@/components/inspections/InspectionForm';
import Card from '@/components/ui/Card';
import DueDate from '@/components/ui/DueDate';
import Pagination from '@/components/ui/Pagination';
import WorkRecordList from '@/components/ui/WorkRecordList';
import useFetch from '@/hooks/useFetch';

// 계약의 다음 점검일과 지난 점검 기록. 점검하지 않거나 나가 있는 장비가 없으면 다음 점검일이 없다
function ContractInspections({ contractId }: { contractId: string }) {
  const [page, setPage] = useState(1);
  const due = useFetch<DueInspectionList>('/inspections/due', { contractId }, '다음 점검일을 불러오지 못했습니다');
  const records = useFetch<InspectionList>(
    '/inspections',
    { contractId, page, size: PAGE_SIZE },
    '점검 기록을 불러오지 못했습니다',
  );
  const [removeError, setRemoveError] = useState('');
  const [removing, setRemoving] = useState(false);
  const next = due.data?.items[0];
  const error = due.error || records.error || removeError;

  // 기록이 바뀌면 첫 쪽부터 다시 보여 준다
  const reload = () => {
    setPage(1);
    due.reload();
    records.reload();
  };

  const remove = async (id: string) => {
    setRemoveError('');
    setRemoving(true);
    try {
      await api.delete(`/inspections/${id}`);
    } catch (err) {
      setRemoveError(apiErrorMessage(err, '지우지 못했습니다. 다시 시도하세요'));
    } finally {
      setRemoving(false);
      reload();
    }
  };

  return (
    <div className="space-y-4">
      <Card title="정기점검 기록" flush>
        {error && (
          <p role="alert" className="px-5 py-4 text-sm text-red-500">
            {error}
          </p>
        )}
        {next && (
          <p className="border-b border-slate-100 px-5 py-3 text-sm text-slate-950">
            <span className="mr-4 text-slate-500">다음 점검</span>
            <DueDate date={dateOnly(next.nextInspectionOn)} />
          </p>
        )}
        {records.data && (
          <WorkRecordList
            records={records.data.items.map(({ id, inspectedOn, work, actorMember, serviceRequest, parts }) => ({
              id,
              date: inspectedOn.slice(0, 10),
              work,
              memberName: actorMember.user.name,
              ...(parts.length > 0 && {
                note: `쓴 소모품: ${partsLabel(parts)}`,
                removeNotice: '쓴 소모품은 재고로 돌아와요',
              }),
              ...(serviceRequest && {
                note: (
                  <>
                    고친 것:{' '}
                    <Link to={`/service-requests/${serviceRequest.id}`} className="text-indigo-600 hover:underline">
                      {serviceRequest.symptom}
                    </Link>
                  </>
                ),
                removeNotice: '함께 만든 AS와 거기에 적은 소모품은 그대로 남아요',
              }),
            }))}
            title="점검 기록"
            disabled={removing}
            onRemove={({ id }) => void remove(id)}
          />
        )}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
          <InspectionForm contractId={contractId} onDone={reload} />
        </div>
      </Card>
      {records.data && <Pagination page={page} total={records.data.total} size={PAGE_SIZE} onChange={setPage} />}
    </div>
  );
}

const PAGE_SIZE = 10;

export default ContractInspections;
