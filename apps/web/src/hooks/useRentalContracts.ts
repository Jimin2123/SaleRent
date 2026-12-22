import { useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { RentalContractList } from '@/api/rentalContracts';

interface RentalContractsQuery {
  q?: string;
  status?: string;
  partnerId?: string;
  assetId?: string;
  page: number;
  size: number;
}

// 렌탈 계약 목록을 불러온다. 조건이 바뀌면 다시 불러온다. 빈 조건은 보내지 않는다
function useRentalContracts({ q, status, partnerId, assetId, page, size }: RentalContractsQuery) {
  const [list, setList] = useState<RentalContractList | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get<RentalContractList>('/rental-contracts', {
        params: { q: q || undefined, status: status || undefined, partnerId, assetId, page, size },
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
  }, [q, status, partnerId, assetId, page, size]);

  return { list, error };
}

export default useRentalContracts;
