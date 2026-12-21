import type { ComponentProps } from 'react';

interface TextFieldProps extends ComponentProps<'input'> {
  label?: string;
  required?: boolean;
}

function TextField({ label, required, className = '', ...inputProps }: TextFieldProps) {
  const input = (
    <input
      {...inputProps}
      className={`flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none md:text-sm ${className}`}
    />
  );

  if (!label) return input;

  return (
    <label className="block space-y-2">
      <span className="block text-sm leading-none font-medium text-slate-950">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {input}
    </label>
  );
}

export default TextField;
