import type { ComponentProps } from 'react';

// 표 행 안의 작은 글자 버튼 (수정, 비활성 등)
function TextButton({ className = '', type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className={`text-sm font-medium text-slate-500 hover:text-indigo-600 disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

export default TextButton;
