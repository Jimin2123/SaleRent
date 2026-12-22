import type { ReactNode } from 'react';

// 상세 화면의 이름표·값 목록 (두 칸). 비어 있는 값은 —로 보여 준다
function InfoList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="space-y-1">
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-slate-950">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default InfoList;
