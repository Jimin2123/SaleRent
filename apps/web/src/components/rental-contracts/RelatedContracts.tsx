import { useState } from 'react';

import RentalContractsTable from '@/components/rental-contracts/RentalContractsTable';
import Card from '@/components/ui/Card';
import Pagination from '@/components/ui/Pagination';
import useRentalContracts from '@/hooks/useRentalContracts';

// 거래처나 장비의 렌탈 계약. 끝난 계약도 보여 준다
function RelatedContracts(filter: { partnerId: string } | { assetId: string }) {
  const [page, setPage] = useState(1);
  const { list, error } = useRentalContracts({ ...filter, page, size: PAGE_SIZE });

  return (
    <div className="space-y-4">
      <Card title="렌탈 계약" flush>
        {error ? (
          <p role="alert" className="p-4 text-sm text-red-500">
            {error}
          </p>
        ) : (
          <RentalContractsTable list={list} emptyText="렌탈 계약이 없습니다" />
        )}
      </Card>
      {list && <Pagination page={page} total={list.total} size={PAGE_SIZE} onChange={setPage} />}
    </div>
  );
}

const PAGE_SIZE = 10;

export default RelatedContracts;
