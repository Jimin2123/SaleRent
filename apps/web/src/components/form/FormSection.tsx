import type { ReactNode } from 'react';

interface FormSectionProps {
  title: string;
  description: string;
  children: ReactNode;
}

// 왼쪽에 섹션 제목·설명, 오른쪽에 입력 칸을 두는 한 줄
function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className="grid gap-6 border-b border-slate-200 py-8 first:pt-0 last:border-0 last:pb-0 md:grid-cols-[220px_1fr]">
      <div>
        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export default FormSection;
