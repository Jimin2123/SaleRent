import { useSearchParams } from 'react-router';

// 목록 조건을 주소에 둔다. 바꾼 조건만 반영하고 페이지는 처음으로 돌린다
function useListParams() {
  const [params, setParams] = useSearchParams();
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ ...changes, page: changes.page ?? '' })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };
  return { params, q: params.get('q') ?? '', page: Number(params.get('page')) || 1, update };
}

export default useListParams;
