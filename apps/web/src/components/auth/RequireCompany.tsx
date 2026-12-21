import { Outlet } from 'react-router';

import NoCompanyNotice from '@/components/auth/NoCompanyNotice';
import { useAuthStore } from '@/stores/authStore';

// 회사 데이터를 쓰는 경로를 감싼다. 재직 중인 회사가 없으면 안내만 보여 준다
function RequireCompany() {
  const companyId = useAuthStore((s) => s.companyId);
  if (!companyId) return <NoCompanyNotice />;
  return <Outlet />;
}

export default RequireCompany;
