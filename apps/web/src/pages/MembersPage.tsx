import { useSearchParams } from 'react-router';

import PageHeader from '@/components/layout/PageHeader';
import InvitationsPanel from '@/components/members/InvitationsPanel';
import MembersPanel from '@/components/members/MembersPanel';
import useCurrentMember from '@/hooks/useCurrentMember';

// 직원 목록은 회사 멤버 누구나, 초대 탭은 매니저 이상만 보인다. 탭은 주소(?tab=)에 둔다
function MembersPage() {
  const { isManager } = useCurrentMember();
  const [params, setParams] = useSearchParams();
  const tabs = isManager ? TABS : TABS.slice(0, 1);
  const tab = tabs.find((t) => t.value === params.get('tab'))?.value ?? 'members';

  return (
    <div className="space-y-4">
      <PageHeader title="직원" description="함께 쓰는 직원을 초대하고 역할을 정해요" />

      {tabs.length > 1 && (
        <div role="tablist" className="flex gap-1 border-b border-slate-200">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setParams(t.value === 'members' ? {} : { tab: t.value }, { replace: true })}
              className="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 hover:text-slate-900 aria-selected:border-indigo-500 aria-selected:text-indigo-600"
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div role="tabpanel">{tab === 'members' ? <MembersPanel /> : <InvitationsPanel />}</div>
    </div>
  );
}

const TABS = [
  { value: 'members', label: '직원' },
  { value: 'invitations', label: '초대' },
];

export default MembersPage;
