import { useCallback, useEffect, useState } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';

// GET 요청 하나를 불러온다. 주소나 조건이 바뀌면 다시 불러오고, reload를 부르면 같은 조건으로 다시 불러온다
// 조건이 바뀌면 새 응답이 올 때까지 앞 응답을 돌려주지 않아, 다른 달의 값이 잠깐 보이지 않는다. 빈 조건은 보내지 않는다
function useFetch<T>(url: string, params: Record<string, string | number>, errorText: string) {
  const query = JSON.stringify(Object.entries(params).filter(([, value]) => value !== ''));
  const key = `${url} ${query}`;
  const [result, setResult] = useState<{ key: string; data: T | null; error: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get<T>(url, { params: Object.fromEntries(JSON.parse(query) as [string, string | number][]) })
      .then(({ data }) => {
        if (!ignore) setResult({ key, data, error: '' });
      })
      .catch((err: unknown) => {
        if (!ignore) setResult({ key, data: null, error: apiErrorMessage(err, errorText) });
      });
    return () => {
      ignore = true;
    };
  }, [key, url, query, errorText, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const current = result?.key === key ? result : null;

  return { data: current?.data ?? null, error: current?.error ?? '', reload };
}

export default useFetch;
