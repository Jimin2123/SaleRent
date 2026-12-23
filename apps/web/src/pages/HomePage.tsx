import NoCompanyNotice from '@/components/auth/NoCompanyNotice';
import Dashboard from '@/components/dashboard/Dashboard';
import LandingPage from '@/components/landing/LandingPage';
import { useAuthStore } from '@/stores/authStore';

// 로그인 전에는 서비스 소개, 로그인 후에는 대시보드를 보여 준다
// 재직 중인 회사가 없으면 초대를 받으라는 안내를 보여 준다
function HomePage() {
  const status = useAuthStore((s) => s.status);
  const companyId = useAuthStore((s) => s.companyId);
  if (status === 'guest') return <LandingPage />;
  if (status === 'authenticated' && !companyId) return <NoCompanyNotice />;
  // key로 회사를 바꾸면 앞 회사의 내용을 지우고 새로 불러온다
  return companyId && <Dashboard key={companyId} />;
}

export default HomePage;
