import type { Partner, PartnerContact, PartnerSite } from '../generated/prisma/client.js';
import type { PartnerStatus } from '../generated/prisma/enums.js';

export interface PartnerList {
  items: Partner[];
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

export type PartnerDetail = Partner & { contacts: PartnerContact[]; sites: PartnerSite[] };
