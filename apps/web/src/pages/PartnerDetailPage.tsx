import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { PARTNER_STATUS_LABEL, type PartnerStatus } from '@/api/partners';
import PageHeader from '@/components/layout/PageHeader';
import PartnerContactsPanel from '@/components/partners/PartnerContactsPanel';
import PartnerInfo from '@/components/partners/PartnerInfo';
import PartnerSitesPanel from '@/components/partners/PartnerSitesPanel';
import PartnerStatusBadge from '@/components/partners/PartnerStatusBadge';
import RelatedContracts from '@/components/rental-contracts/RelatedContracts';
import ButtonLink from '@/components/ui/ButtonLink';
import usePartner from '@/hooks/usePartner';
import useRentalContracts from '@/hooks/useRentalContracts';
import { useAuthStore } from '@/stores/authStore';

// 거래처 상세. 탭은 주소(?tab=)에 둬서 새로고침해도 유지된다
function PartnerDetailPage() {
  const { id } = useParams();
  const { partner, error, reload } = usePartner(id);
  // 탭에 보여 줄 계약 수만 쓴다. 목록은 계약 탭에서 따로 불러온다
  const { list: contracts } = useRentalContracts({ partnerId: id, page: 1, size: 1 });
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get('tab'))?.value ?? 'info';
  // 거래 상태 변경은 매니저 이상만 할 수 있다 (API도 막는다)
  const canChangeStatus = useAuthStore((s) =>
    s.user?.memberships.some((m) => m.company.id === s.companyId && MANAGER_ROLES.includes(m.role)),
  );
  const [statusError, setStatusError] = useState('');

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }
  if (!partner) return <p className="text-sm text-slate-500">불러오는 중…</p>;

  const changeStatus = async (status: PartnerStatus) => {
    setStatusError('');
    try {
      await api.patch(`/partners/${partner.id}/status`, { status });
      reload();
    } catch (err) {
      setStatusError(apiErrorMessage(err, '상태를 바꾸지 못했습니다'));
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={partner.name}
        description={[
          partner.partyType === 'BUSINESS' ? '사업자' : '개인',
          [partner.isCustomer && '매출거래처', partner.isSupplier && '매입거래처'].filter(Boolean).join(' · '),
        ].join(' · ')}
        actions={
          <>
            {canChangeStatus ? (
              <select
                aria-label="거래 상태"
                value={partner.status}
                onChange={(e) => void changeStatus(e.target.value as PartnerStatus)}
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
              >
                {Object.entries(PARTNER_STATUS_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="flex items-center">
                <PartnerStatusBadge status={partner.status} />
              </span>
            )}
            <ButtonLink to={`/partners/${partner.id}/edit`} variant="outline">
              수정
            </ButtonLink>
          </>
        }
      />
      {statusError && (
        <p role="alert" className="text-sm text-red-500">
          {statusError}
        </p>
      )}

      <div role="tablist" className="flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setParams(t.value === 'info' ? {} : { tab: t.value }, { replace: true })}
            className="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 hover:text-slate-900 aria-selected:border-indigo-500 aria-selected:text-indigo-600"
          >
            {t.label}
            {t.value === 'contacts' && ` ${partner.contacts.length}`}
            {t.value === 'sites' && ` ${partner.sites.length}`}
            {t.value === 'contracts' && contracts && ` ${contracts.total}`}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'info' && <PartnerInfo partner={partner} />}
        {tab === 'contacts' && (
          <PartnerContactsPanel partnerId={partner.id} contacts={partner.contacts} onChanged={reload} />
        )}
        {tab === 'sites' && <PartnerSitesPanel partnerId={partner.id} sites={partner.sites} onChanged={reload} />}
        {tab === 'contracts' && <RelatedContracts partnerId={partner.id} />}
      </div>
    </div>
  );
}

const TABS = [
  { value: 'info', label: '기본 정보' },
  { value: 'contacts', label: '담당자' },
  { value: 'sites', label: '장소' },
  { value: 'contracts', label: '계약' },
];

const MANAGER_ROLES = ['OWNER', 'MANAGER'];

export default PartnerDetailPage;
