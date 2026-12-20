import LandingPage from '@/components/landing/LandingPage';
import { useAuthStore } from '@/stores/authStore';

// 로그인 전에는 서비스 소개, 로그인 후에는 대시보드(준비 중)를 보여 준다
function HomePage() {
  const status = useAuthStore((s) => s.status);
  if (status === 'guest') return <LandingPage />;
  return null;
}

export default HomePage;
