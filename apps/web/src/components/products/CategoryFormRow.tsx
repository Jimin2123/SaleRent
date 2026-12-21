import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';

import { apiErrorMessage } from '@/api/error';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface CategoryFormRowProps {
  // 수정이면 지금 값, 추가면 비움
  initial?: { name: string; sortOrder: number };
  // 중분류 추가·수정이면 들여 쓴다
  indent?: boolean;
  placeholder: string;
  onSubmit: (body: { name: string; sortOrder: number }) => Promise<void>;
  onCancel: () => void;
}

// 분류 표 안에서 바로 쓰는 추가·수정 한 줄. 이름 오류(빈 값, 같은 이름)는 이름 칸 아래에 보여 준다
function CategoryFormRow({ initial, indent = false, placeholder, onSubmit, onCancel }: CategoryFormRowProps) {
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const sortOrder = Number(form.get('sortOrder') || 0);
    if (!name) {
      setNameError('분류 이름을 입력하세요');
      e.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus();
      return;
    }
    setNameError('');
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({ name, sortOrder: Math.max(0, Math.floor(sortOrder)) });
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 409) {
        setNameError(apiErrorMessage(err, '같은 이름의 분류가 이미 있습니다'));
      } else {
        setError(apiErrorMessage(err, '입력한 내용을 다시 확인하세요'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <tr className="border-b border-slate-100 bg-indigo-50/40 last:border-0">
      <td colSpan={4} className="px-4 py-3">
        <form onSubmit={handleSubmit} noValidate className={`flex flex-wrap items-start gap-2 ${indent ? 'pl-6' : ''}`}>
          <div className="w-64">
            <TextField
              name="name"
              aria-label="분류 이름"
              defaultValue={initial?.name}
              placeholder={placeholder}
              maxLength={50}
              error={nameError}
              autoFocus
            />
          </div>
          <div className="w-24">
            <TextField
              name="sortOrder"
              type="number"
              aria-label="순서"
              min={0}
              defaultValue={initial?.sortOrder ?? 0}
            />
          </div>
          <Button type="submit" disabled={submitting}>
            저장
          </Button>
          <Button variant="outline" onClick={onCancel}>
            취소
          </Button>
          {error && (
            <p role="alert" className="w-full text-sm text-red-500">
              {error}
            </p>
          )}
        </form>
      </td>
    </tr>
  );
}

export default CategoryFormRow;
