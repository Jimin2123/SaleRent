import type { Partner, PartnerContact, PartnerSite } from '../generated/prisma/client.js';
import type { MemberStatus, PartnerStatus } from '../generated/prisma/enums.js';

// 우리 쪽 담당 직원. 정지·퇴사했어도 이름은 보여 준다
export interface PartnerManager {
  id: string;
  status: MemberStatus;
  user: { name: string };
}

export type PartnerWithManager = Partner & { managerMember: PartnerManager | null };

export interface PartnerList {
  items: PartnerWithManager[];
  total: number;
  page: number;
  size: number;
}

// 같은 사업자번호로 이미 등록된 거래처 (등록 화면 경고용)
export interface PartnerDuplicate {
  id: string;
  name: string;
  status: PartnerStatus;
}

export type PartnerDetail = PartnerWithManager & { contacts: PartnerContact[]; sites: PartnerSite[] };
