import { useState } from 'react';

function HeaderSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleBlur = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative hidden sm:block">
      {/* 닫힌 상태: 아이콘 + placeholder */}
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-70 items-center gap-1.5 text-sm text-slate-500 hover:text-slate-950"
        >
          <SearchIcon className="size-4 flex-none" />
          <span>검색</span>
        </button>
      ) : (
        /* 열린 상태: 아이콘 + 밑줄 입력창 */
        <div className="flex items-center gap-2">
          <SearchIcon className="size-4 flex-none text-indigo-500" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={handleBlur}
            placeholder="검색"
            className="w-64 border-0 border-b-2 border-indigo-500 bg-transparent pt-0.5 pb-1 text-sm text-slate-950 placeholder:text-slate-500 focus:outline-none"
          />
        </div>
      )}

      {/* 드롭다운 — 항상 마운트, opacity/transform 전환 */}
      <div
        onMouseDown={(e) => e.preventDefault()}
        className={`absolute top-10 left-0 z-50 w-85 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl transition-all duration-150 ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0'
        }`}
      >
        <div className="max-h-80 overflow-auto p-2.5">
          <div className="px-2 pt-1 pb-2 text-[11px] font-bold text-slate-500">최근 검색</div>
          <div className="px-4 py-5 text-center text-sm text-slate-500">검색 결과가 없습니다</div>
        </div>
      </div>
    </div>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export default HeaderSearch;
