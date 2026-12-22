import PageHeader from '@/components/layout/PageHeader';
import BankAccountsPanel from '@/components/settings/BankAccountsPanel';
import BillingSettingsSection from '@/components/settings/BillingSettingsSection';
import InspectionSettingsSection from '@/components/settings/InspectionSettingsSection';
import LoginLinksSection from '@/components/settings/LoginLinksSection';
import Card from '@/components/ui/Card';
import useCurrentMember from '@/hooks/useCurrentMember';

// 청구와 정기점검 설정은 매니저 이상에게만, 입금 계좌는 직원에게도 보인다. 재직 중인 회사가 없으면 회사 설정은 모두 숨긴다
function SettingsPage() {
  const { role, isManager } = useCurrentMember();
  return (
    <div className="space-y-4">
      <PageHeader title="설정" />
      <Card>
        <LoginLinksSection />
      </Card>
      {isManager && (
        <>
          <Card title="청구 설정">
            <BillingSettingsSection />
          </Card>
          <Card title="정기점검">
            <InspectionSettingsSection />
          </Card>
        </>
      )}
      {role && <BankAccountsPanel />}
    </div>
  );
}

export default SettingsPage;
