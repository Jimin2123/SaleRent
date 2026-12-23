import { useSearchParams } from 'react-router';

import PageHeader from '@/components/layout/PageHeader';
import PaymentHistoryPanel from '@/components/payments/PaymentHistoryPanel';
import ReceivablesPanel from '@/components/payments/ReceivablesPanel';
import ButtonLink from '@/components/ui/ButtonLink';

// 미수와 입금 내역. 탭은 주소(?tab=)에 두고, 탭을 옮기면 검색 조건은 비운다
function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'history' ? 'history' : 'receivables';

  return (
    <div className="space-y-4">
      <PageHeader
        title="수납"
        description="확정한 청구서와 판매, 완료한 AS의 돈을 받았는지 거래처별로 확인해요"
        actions={<ButtonLink to="/payments/new">+ 입금 기록</ButtonLink>}
      />
      <div role="tablist" className="flex gap-1 border-b border-slate-200">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setParams(value === 'receivables' ? {} : { tab: value })}
            className="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 hover:text-slate-900 aria-selected:border-indigo-500 aria-selected:text-indigo-600"
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="space-y-4">
        {tab === 'history' ? <PaymentHistoryPanel /> : <ReceivablesPanel />}
      </div>
    </div>
  );
}

const TABS = [
  { value: 'receivables', label: '미수' },
  { value: 'history', label: '입금 내역' },
];

export default PaymentsPage;
