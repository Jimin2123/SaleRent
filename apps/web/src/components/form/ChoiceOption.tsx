import type { ComponentProps } from 'react';

interface ChoiceOptionProps extends Omit<ComponentProps<'input'>, 'type' | 'className'> {
  type: 'radio' | 'checkbox';
  label: string;
}

// 라디오·체크박스를 버튼처럼 보이게 한 선택지
function ChoiceOption({ label, ...inputProps }: ChoiceOptionProps) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-sm font-medium text-slate-950 hover:bg-slate-100 has-checked:border-indigo-500 has-checked:bg-indigo-50 has-checked:text-indigo-600 has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 has-focus-visible:ring-offset-2">
      <input {...inputProps} className="sr-only" />
      {label}
    </label>
  );
}

export default ChoiceOption;
