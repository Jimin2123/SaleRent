import { useCallback, useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { RentalContractDetail } from '@/api/rentalContracts';

// 렌탈 계약 상세(장비 포함)를 불러온다. reload를 부르면 다시 불러온다
function useRentalContract(id: string | undefined) {
  const [contract, setContract] = useState<RentalContractDetail | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    api
      .get<RentalContractDetail>(`/rental-contracts/${id}`)
      .then(({ data }) => {
        if (ignore) return;
        setContract(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '계약을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [id, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { contract, error, reload };
}

export default useRentalContract;
