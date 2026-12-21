import NoCompanyNotice from '@/components/auth/NoCompanyNotice';
import LandingPage from '@/components/landing/LandingPage';
import { useAuthStore } from '@/stores/authStore';

// 로그인 전에는 서비스 소개, 로그인 후에는 대시보드(준비 중)를 보여 준다
// 재직 중인 회사가 없으면 초대를 받으라는 안내를 보여 준다
function HomePage() {
  const status = useAuthStore((s) => s.status);
  const companyId = useAuthStore((s) => s.companyId);
  if (status === 'guest') return <LandingPage />;
  if (status === 'authenticated' && !companyId) return <NoCompanyNotice />;
  return null;
}

export default HomePage;
