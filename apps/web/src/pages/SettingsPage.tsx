import LoginLinksSection from '@/components/settings/LoginLinksSection';

function SettingsPage() {
  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-lg font-semibold text-slate-950">설정</h1>
      <LoginLinksSection />
    </div>
  );
}

export default SettingsPage;
