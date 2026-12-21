import { useCallback, useEffect, useState } from 'react';

import type { Asset, AssetHistory } from '@/api/assets';
import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';

// 자산과 상태 이력을 함께 불러온다. reload를 부르면 둘 다 다시 불러온다
function useAsset(id: string | undefined) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const [histories, setHistories] = useState<AssetHistory[] | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    Promise.all([api.get<Asset>(`/assets/${id}`), api.get<AssetHistory[]>(`/assets/${id}/histories`)])
      .then(([a, h]) => {
        if (ignore) return;
        setAsset(a.data);
        setHistories(h.data);
        setError('');
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '자산을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [id, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { asset, histories, error, reload };
}

export default useAsset;
