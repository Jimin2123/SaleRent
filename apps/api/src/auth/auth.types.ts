import type { MemberRole } from '../generated/prisma/client.js';

// Access Token(JWT) 내용
export interface AccessTokenPayload {
  sub: string; // userId
  cid?: string; // 선택한 companyId
  role?: MemberRole; // 선택한 사업자에서의 역할
}

// JwtAuthGuard가 request.user에 넣는 값
export interface AuthUser {
  userId: string;
  companyId: string | null;
  role: MemberRole | null;
}

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

export interface CompanySummary {
  id: string;
  name: string;
  role: MemberRole;
}
