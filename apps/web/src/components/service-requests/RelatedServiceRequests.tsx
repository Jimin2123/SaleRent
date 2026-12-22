import { useState } from 'react';

import type { ServiceRequestList } from '@/api/serviceRequests';
import ServiceRequestsTable from '@/components/service-requests/ServiceRequestsTable';
import Card from '@/components/ui/Card';
import Pagination from '@/components/ui/Pagination';
import useFetch from '@/hooks/useFetch';

// 이 장비의 지난 AS. 다른 거래처에 나가 있을 때의 것도 보여 준다
function RelatedServiceRequests({ assetId }: { assetId: string }) {
  const [page, setPage] = useState(1);
  const { data: list, error } = useFetch<ServiceRequestList>(
    '/service-requests',
    { assetId, page, size: PAGE_SIZE },
    'AS 기록을 불러오지 못했습니다',
  );

  return (
    <div className="space-y-4">
      <Card title="AS 기록" flush>
        {error ? (
          <p role="alert" className="p-4 text-sm text-red-500">
            {error}
          </p>
        ) : (
          <ServiceRequestsTable list={list} emptyText="AS 기록이 없습니다" />
        )}
      </Card>
      {list && <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={setPage} />}
    </div>
  );
}

const PAGE_SIZE = 10;

export default RelatedServiceRequests;
