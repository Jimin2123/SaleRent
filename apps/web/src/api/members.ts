// 직원·초대 API 응답 타입과 화면에 쓰는 이름표

export type MemberRole = 'OWNER' | 'MANAGER' | 'STAFF';
export type MemberStatus = 'ACTIVE' | 'SUSPENDED' | 'LEFT';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'CANCELED';

// GET /members
export interface Member {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  role: MemberRole;
  status: MemberStatus;
  joinedAt: string;
  leftAt: string | null;
}

// GET /invitations. 기간이 지난 대기 초대는 EXPIRED로 온다
export interface Invitation {
  id: string;
  inviteeEmail: string;
  role: MemberRole;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  invitedBy: { name: string };
}

// POST /invitation-links/preview. hasAccount면 로그인 후 수락, 아니면 새 계정 가입
export interface InvitationPreview {
  companyName: string;
  role: MemberRole;
  inviteeEmail: string;
  expiresAt: string;
  hasAccount: boolean;
}

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = { OWNER: '대표', MANAGER: '매니저', STAFF: '직원' };

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = { ACTIVE: '재직', SUSPENDED: '정지', LEFT: '퇴사' };

// 클수록 높은 역할 (api의 CompanyGuard.RANK와 같다)
export const MEMBER_ROLE_RANK: Record<MemberRole, number> = { OWNER: 3, MANAGER: 2, STAFF: 1 };

// 초대할 수 있는 역할 (대표는 위임으로만)
export const INVITABLE_ROLES: MemberRole[] = ['MANAGER', 'STAFF'];
