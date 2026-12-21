import PageHeader from '@/components/layout/PageHeader';
import LoginLinksSection from '@/components/settings/LoginLinksSection';
import Card from '@/components/ui/Card';

function SettingsPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="설정" />
      <Card>
        <LoginLinksSection />
      </Card>
    </div>
  );
}

export default SettingsPage;
