import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  // 오른쪽 버튼 자리 (예: 등록)
  actions?: ReactNode;
}

// 본문 맨 위 제목 줄. 모든 화면이 같은 제목 크기·간격을 쓰도록 한다
function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export default PageHeader;
