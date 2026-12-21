import type { ReactNode } from 'react';

interface LandingSectionProps {
  // 헤더 링크(content/landing.ts의 LANDING_NAV)가 이동할 위치
  id?: string;
  title: string;
  description?: string;
  children: ReactNode;
}

// 소개 화면 섹션의 공통 틀: 위 구분선, 왼쪽 제목·설명, 오른쪽 내용 (좁은 화면에서는 위아래)
function LandingSection({ id, title, description, children }: LandingSectionProps) {
  return (
    <section id={id} className="scroll-mt-4 border-t border-slate-200">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 lg:grid-cols-[280px_1fr] lg:gap-16 lg:py-20">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950">{title}</h2>
          {description && <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{description}</p>}
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
}

export default LandingSection;
