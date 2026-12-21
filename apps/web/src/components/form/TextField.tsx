import { useId, type ComponentProps } from 'react';

import FieldError from '@/components/form/FieldError';

interface TextFieldProps extends ComponentProps<'input'> {
  label?: string;
  required?: boolean;
  // 있으면 칸을 빨갛게 하고 칸 바로 아래에 문구를 보여 준다
  error?: string;
}

function TextField({ label, required, error, className = '', ...inputProps }: TextFieldProps) {
  const errorId = useId();
  const input = (
    <input
      {...inputProps}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={`flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none aria-invalid:border-red-500 aria-invalid:focus-visible:ring-red-500 md:text-sm ${className}`}
    />
  );
  const message = error && <FieldError id={errorId}>{error}</FieldError>;

  if (!label) {
    return message ? (
      <div className="space-y-1.5">
        {input}
        {message}
      </div>
    ) : (
      input
    );
  }

  return (
    <label className="block space-y-2">
      <span className="block text-sm leading-none font-medium text-slate-950">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {input}
      {message}
    </label>
  );
}

export default TextField;
