import { useId, useState, type KeyboardEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import FieldError from '@/components/form/FieldError';

// 재고 목록처럼 항목에 id가 없으면 품목 id로 구분한다
type Pickable = { id: string } | { product: { id: string } };

interface SearchPickerProps<T> {
  label: string;
  required?: boolean;
  placeholder: string;
  // 목록 API 주소와 늘 붙이는 조건. 키워드는 q로 보낸다
  path: string;
  params: Record<string, string>;
  itemLabel: (item: T) => string;
  onPick: (item: T) => void;
  // 이미 골라서 결과에서 뺄 항목
  excludeIds?: string[];
  error?: string;
}

// 항목이 많은 목록에서 하나 고르기. 키워드를 치고 엔터를 누르면 맞는 것이 뜨고, 하나를 고른다
// 빈 칸에서 엔터를 누르면 앞에서부터 보인다
function SearchPicker<T extends Pickable>(props: SearchPickerProps<T>) {
  const { label, required, placeholder, path, params, itemLabel, onPick, excludeIds = [], error } = props;
  const [query, setQuery] = useState('');
  // 찾기 전이면 null
  const [found, setFound] = useState<{ items: T[]; total: number } | null>(null);
  const [requestError, setRequestError] = useState('');
  const errorId = useId();
  const message = requestError || error;
  const items = found?.items.filter((item) => !excludeIds.includes(idOf(item))) ?? [];

  const search = async () => {
    setRequestError('');
    try {
      const { data } = await api.get<{ items: T[]; total: number }>(path, {
        params: { ...params, q: query.trim() || undefined, size: SEARCH_SIZE },
      });
      setFound(data);
    } catch (err) {
      setRequestError(apiErrorMessage(err, '찾지 못했어요. 다시 시도하세요'));
    }
  };

  // 엔터는 폼 제출이 아니라 찾기
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void search();
  };

  const pick = (item: T) => {
    setQuery('');
    setFound(null);
    onPick(item);
  };

  return (
    <div className="space-y-2">
      <label className="block space-y-2">
        <span className="block text-sm leading-none font-medium text-slate-950">
          {label} {required && <span className="text-red-500">*</span>}
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? errorId : undefined}
          maxLength={100}
          placeholder={placeholder}
          className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none aria-invalid:border-red-500 md:text-sm"
        />
      </label>
      {found && (
        // 5개까지 보이고 그보다 많으면 스크롤
        <ul
          aria-label={`찾은 ${label}`}
          className="max-h-[11.5rem] divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 text-sm"
        >
          {items.map((item) => (
            <li key={idOf(item)}>
              <button
                type="button"
                onClick={() => pick(item)}
                className="h-9 w-full truncate px-3 text-left text-slate-950 hover:bg-slate-50"
              >
                {itemLabel(item)}
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="px-3 py-2 text-slate-500">고를 수 있는 항목이 없어요</li>}
          {found.total > found.items.length && (
            <li className="px-3 py-2 text-slate-500">더 있어요. 키워드를 넣어 좁혀 보세요</li>
          )}
        </ul>
      )}
      {message && <FieldError id={errorId}>{message}</FieldError>}
    </div>
  );
}

const SEARCH_SIZE = 50;

function idOf(item: Pickable) {
  return 'id' in item ? item.id : item.product.id;
}

export default SearchPicker;
