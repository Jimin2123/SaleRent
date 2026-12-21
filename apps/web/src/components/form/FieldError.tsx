import type { ReactNode } from 'react';

// 입력 칸 바로 아래에 붙는 빨간 오류 문구
function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="text-sm text-red-500">
      {children}
    </p>
  );
}

export default FieldError;
