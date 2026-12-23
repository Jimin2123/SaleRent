import { Link } from 'react-router';

import PageHeader from '@/components/layout/PageHeader';
import Card from '@/components/ui/Card';

// 계약이 하나도 없는 회사에 보여 주는 등록 순서
function StartGuide() {
  return (
    <div className="space-y-4">
      <PageHeader title="대시보드" description="첫 계약을 등록하면 이번 달에 할 일이 여기에 보여요" />
      <Card title="이 순서로 등록하세요" flush>
        <ol className="divide-y divide-slate-100 text-sm">
          {STEPS.map(({ to, title, detail }, i) => (
            <li key={to}>
              <Link to={to} className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50">
                <span className="flex size-7 flex-none items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-medium text-slate-950">{title}</span>
                  <span className="block text-slate-500">{detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

const STEPS = [
  { to: '/partners/new', title: '거래처 등록', detail: '장비를 빌려줄 곳' },
  { to: '/products/new', title: '품목 등록', detail: '빌려주는 장비의 모델' },
  { to: '/assets/new', title: '자산 등록', detail: '가지고 있는 장비 한 대 한 대' },
  { to: '/rental-contracts/new', title: '계약 등록', detail: '거래처에 어떤 장비를 얼마에 빌려주는지' },
];

export default StartGuide;
