import type { MemberRole, MemberStatus } from '../generated/prisma/enums.js';

// 직원 목록 한 줄
export interface MemberItem {
  id: string;
  // 화면에서 자기 자신을 알아보는 데 쓴다
  userId: string;
  name: string;
  email: string | null;
  role: MemberRole;
  status: MemberStatus;
  joinedAt: Date;
  leftAt: Date | null;
}
