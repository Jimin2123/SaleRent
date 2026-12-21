import type { ComponentProps } from 'react';

interface ChoiceOptionProps extends Omit<ComponentProps<'input'>, 'type' | 'className'> {
  type: 'radio' | 'checkbox';
  label: string;
}

// 라디오·체크박스를 버튼처럼 보이게 한 선택지
// relative: 숨긴 input이 label 위치에 있어야 포커스·스크롤이 이 칸으로 온다
function ChoiceOption({ label, ...inputProps }: ChoiceOptionProps) {
  return (
    <label className="relative flex h-10 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-sm font-medium text-slate-950 hover:bg-slate-100 has-checked:border-indigo-500 has-checked:bg-indigo-50 has-checked:text-indigo-600 has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 has-focus-visible:ring-offset-2 has-aria-invalid:border-red-500">
      <input {...inputProps} className="sr-only" />
      {label}
    </label>
  );
}

export default ChoiceOption;
