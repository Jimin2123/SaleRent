import PageHeader from '@/components/layout/PageHeader';
import BillingSettingsSection from '@/components/settings/BillingSettingsSection';
import LoginLinksSection from '@/components/settings/LoginLinksSection';
import Card from '@/components/ui/Card';
import useCurrentMember from '@/hooks/useCurrentMember';

// 청구 설정은 회사 설정이라 매니저 이상에게만 보인다
function SettingsPage() {
  const { isManager } = useCurrentMember();
  return (
    <div className="space-y-4">
      <PageHeader title="설정" />
      <Card>
        <LoginLinksSection />
      </Card>
      {isManager && (
        <Card title="청구 설정">
          <BillingSettingsSection />
        </Card>
      )}
    </div>
  );
}

export default SettingsPage;
