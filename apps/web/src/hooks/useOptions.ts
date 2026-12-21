import { useEffect, useState } from 'react';

import { api } from '@/api/client';

// 고르기 칸에 쓸 목록 (예: 한 대씩 관리하는 품목, 매입거래처). 못 불러오면 빈 목록으로 둔다
// 목록 API의 items만 쓴다. 한 번에 최대 100개
function useOptions<T>(path: string, params: Record<string, string>) {
  const [items, setItems] = useState<T[]>([]);
  const key = JSON.stringify(params);

  useEffect(() => {
    let ignore = false;
    api
      .get<{ items: T[] }>(path, { params: { ...(JSON.parse(key) as Record<string, string>), size: 100 } })
      .then(({ data }) => {
        if (!ignore) setItems(data.items);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [path, key]);

  return items;
}

export default useOptions;
