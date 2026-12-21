import { useId, useState, type KeyboardEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { categoryPath, type CategorySummary } from '@/api/products';
import FieldError from '@/components/form/FieldError';
import TextButton from '@/components/ui/TextButton';

interface CategoryPickerProps {
  value: CategorySummary | null;
  onChange: (category: CategorySummary | null) => void;
  // 있으면 칸을 빨갛게 하고 아래에 문구를 보여 준다
  error?: string;
}

// 품목 분류 고르기. 키워드를 치고 엔터를 누르면 맞는 분류가 뜨고, 하나를 고른다
// 빈 칸에서 엔터를 누르면 사용 중인 분류가 모두 뜬다
// 맞는 게 없으면 그 이름으로 새 분류(대분류)를 만들어 바로 고른다 (직원 누구나)
function CategoryPicker({ value, onChange, error }: CategoryPickerProps) {
  const [query, setQuery] = useState('');
  // 마지막으로 찾은 키워드와 결과. 찾기 전이면 null
  const [found, setFound] = useState<{ q: string; items: CategorySummary[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const labelId = useId();
  const errorId = useId();
  const message = requestError || error;

  const run = async (request: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setRequestError('');
    try {
      await request();
    } catch (err) {
      setRequestError(apiErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const search = () => {
    const q = query.trim();
    void run(async () => {
      const params = q ? { q } : undefined;
      const { data } = await api.get<CategorySummary[]>('/product-categories/search', { params });
      setFound({ q, items: data });
    }, '분류를 찾지 못했어요');
  };

  const pick = (category: CategorySummary | null) => {
    onChange(category);
    setQuery('');
    setFound(null);
    setRequestError('');
  };

  const create = (name: string) =>
    run(async () => {
      const { data } = await api.post<{ id: string; name: string }>('/product-categories', { name });
      pick({ id: data.id, name: data.name, parent: null });
    }, '분류를 만들지 못했어요');

  // 엔터는 폼 제출이 아니라 찾기
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    search();
  };

  // 같은 이름의 대분류가 이미 있으면 새로 만들기를 보이지 않는다
  // 빈 키워드로는 만들 수 없다
  const canCreate = found?.q && !found.items.some((c) => !c.parent && c.name === found.q);

  return (
    <div className="space-y-2">
      <span id={labelId} className="block text-sm leading-none font-medium text-slate-950">
        분류 <span className="text-red-500">*</span>
      </span>
      {value ? (
        <div className="flex h-10 items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 text-sm">
          <span className="text-slate-950">{categoryPath(value)}</span>
          <TextButton onClick={() => pick(null)} aria-label="분류 바꾸기">
            바꾸기
          </TextButton>
        </div>
      ) : (
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-labelledby={labelId}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? errorId : undefined}
          maxLength={50}
          placeholder="키워드를 넣고 엔터 (비우고 엔터면 전체)"
          className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none aria-invalid:border-red-500 md:text-sm"
        />
      )}
      {!value && found && (
        // 찾은 분류는 5개까지 보이고 그보다 많으면 스크롤. 새로 만들기는 늘 아래에 보인다
        <div className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">
          <ul aria-label="찾은 분류" className="max-h-[11.5rem] divide-y divide-slate-100 overflow-y-auto">
            {found.items.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => pick(c)}
                  className="h-9 w-full px-3 text-left text-slate-950 hover:bg-slate-50"
                >
                  {categoryPath(c)}
                </button>
              </li>
            ))}
            {found.items.length === 0 && <li className="px-3 py-2 text-slate-500">맞는 분류가 없어요</li>}
          </ul>
          {canCreate && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void create(found.q)}
              className="h-9 w-full px-3 text-left font-medium text-indigo-600 hover:bg-slate-50"
            >
              {`'${found.q}' 새 분류로 등록`}
            </button>
          )}
        </div>
      )}
      {message && <FieldError id={errorId}>{message}</FieldError>}
    </div>
  );
}

export default CategoryPicker;
