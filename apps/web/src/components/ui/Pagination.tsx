import Button from '@/components/ui/Button';

interface PaginationProps {
  page: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}

// 목록 아래 이전·다음. 한 페이지에 다 들어가면 안 보인다
function Pagination({ page, total, size, onChange }: PaginationProps) {
  if (total <= size) return null;
  const lastPage = Math.max(1, Math.ceil(total / size));
  return (
    <nav aria-label="페이지" className="flex items-center justify-center gap-3 text-sm text-slate-500">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        이전
      </Button>
      <span>
        {page} / {lastPage}
      </span>
      <Button variant="outline" disabled={page >= lastPage} onClick={() => onChange(page + 1)}>
        다음
      </Button>
    </nav>
  );
}

export default Pagination;
