import type { FormEvent } from 'react';

import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface PartnerSearchFormProps {
  label: string;
  q: string;
  onSearch: (q: string) => void;
}

// 거래처명으로 찾기. key로 주소의 검색어가 바뀌면(뒤로 가기 등) 입력 칸도 맞춘다
function PartnerSearchForm({ label, q, onSearch }: PartnerSearchFormProps) {
  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSearch(String(new FormData(e.currentTarget).get('q') ?? '').trim());
  };
  return (
    <form key={q} onSubmit={handleSearch} role="search" className="flex flex-1 gap-2 sm:w-80">
      <TextField name="q" defaultValue={q} maxLength={100} placeholder="거래처" aria-label={label} />
      <Button type="submit" variant="outline">
        검색
      </Button>
    </form>
  );
}

export default PartnerSearchForm;
