import type { InvitationStatus, MemberRole } from '../generated/prisma/enums.js';

// 회사의 초대 목록 한 줄. 기간이 지난 대기 초대는 EXPIRED로 보여 준다
export interface InvitationItem {
  id: string;
  inviteeEmail: string;
  role: MemberRole;
  status: InvitationStatus;
  expiresAt: Date;
  createdAt: Date;
  invitedBy: { name: string };
}

// 초대 링크로 들어온 사람에게 보여 줄 내용. hasAccount면 로그인 후 수락, 아니면 새 계정 가입
export interface InvitationPreview {
  companyName: string;
  role: MemberRole;
  inviteeEmail: string;
  expiresAt: Date;
  hasAccount: boolean;
}

// 수락해서 합류한 회사
export interface AcceptedInvitation {
  company: { id: string; name: string };
  role: MemberRole;
}
