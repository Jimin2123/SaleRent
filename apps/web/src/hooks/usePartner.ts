import { useCallback, useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { PartnerDetail } from '@/api/partners';

// 거래처 상세(담당자·장소 포함)를 불러온다. reload를 부르면 다시 불러온다
function usePartner(id: string | undefined) {
  const [partner, setPartner] = useState<PartnerDetail | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    api
      .get<PartnerDetail>(`/partners/${id}`)
      .then(({ data }) => {
        if (ignore) return;
        setPartner(data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '거래처를 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [id, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { partner, error, reload };
}

export default usePartner;
