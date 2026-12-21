import type { MemberRole } from '@/api/members';
import { useAuthStore } from '@/stores/authStore';

// 로그인 사용자의 현재 회사 역할. 매니저 이상이면 직원 관리 버튼을 보여 준다 (API도 막는다)
function useCurrentMember() {
  const userId = useAuthStore((s) => s.user?.id);
  const role = useAuthStore(
    (s) => s.user?.memberships.find((m) => m.company.id === s.companyId)?.role as MemberRole | undefined,
  );
  return { userId, role, isManager: role === 'OWNER' || role === 'MANAGER' };
}

export default useCurrentMember;
