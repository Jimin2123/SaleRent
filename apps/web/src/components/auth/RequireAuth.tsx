import { Navigate, Outlet, useLocation } from 'react-router';

import { useAuthStore } from '@/stores/authStore';

// 로그인이 필요한 경로를 감싼다. 비로그인이면 첫 화면으로 보내 로그인 모달을 띄우고,
// 로그인하면 원래 경로로 돌아오도록 경로를 state.from에 담는다
function RequireAuth() {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();

  if (status === 'loading') return null;
  if (status === 'guest') {
    return <Navigate to="/" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

export default RequireAuth;
