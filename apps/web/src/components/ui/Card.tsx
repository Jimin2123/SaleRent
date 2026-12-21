import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  // 제목 줄 오른쪽 (예: 추가 버튼)
  actions?: ReactNode;
  // 표처럼 안쪽 여백 없이 꽉 채울 때
  flush?: boolean;
  children: ReactNode;
}

// 본문 내용을 담는 테두리 상자. 제목을 주면 제목 줄과 구분선이 생긴다
function Card({ title, actions, flush = false, children }: CardProps) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {title && (
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          {actions}
        </div>
      )}
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

export default Card;
