import { useCallback, useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import type { MeterReadingList } from '@/api/meterReadings';

interface MeterReadingsQuery {
  month: string;
  status: string;
  q: string;
  page: number;
  size: number;
}

// 그 달에 검침할 장비를 불러온다. 조건이 바뀌면 다시 불러오고, reload를 부르면 같은 조건으로 다시 불러온다
function useMeterReadings({ month, status, q, page, size }: MeterReadingsQuery) {
  // 다른 달의 장비에 카운터를 넣지 않도록, 조건이 바뀌면 새 목록이 올 때까지 앞 목록을 보여 주지 않는다
  const key = JSON.stringify([month, status, q, page, size]);
  const [result, setResult] = useState<{ key: string; list: MeterReadingList | null; error: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get<MeterReadingList>('/meter-readings', {
        params: { month, status: status || undefined, q: q || undefined, page, size },
      })
      .then(({ data }) => {
        if (!ignore) setResult({ key, list: data, error: '' });
      })
      .catch((err: unknown) => {
        if (!ignore) setResult({ key, list: null, error: apiErrorMessage(err, '검침 목록을 불러오지 못했습니다') });
      });
    return () => {
      ignore = true;
    };
  }, [key, month, status, q, page, size, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const current = result?.key === key ? result : null;

  return { list: current?.list ?? null, error: current?.error ?? '', reload };
}

export default useMeterReadings;
