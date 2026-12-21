// 거래처 API 응답 타입과 화면에 쓰는 이름표

import { MEMBER_STATUS_LABEL, type MemberStatus } from '@/api/members';

export type PartyType = 'INDIVIDUAL' | 'BUSINESS';
export type PartnerStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type PaymentMethod = 'CMS' | 'BANK_TRANSFER' | 'CARD' | 'CASH';
// 목록 필터: SUPPLIER 매입거래처, CUSTOMER 매출거래처
export type PartnerRole = 'SUPPLIER' | 'CUSTOMER';

export interface Partner {
  id: string;
  partyType: PartyType;
  name: string;
  isSupplier: boolean;
  isCustomer: boolean;
  businessRegistrationNo: string | null;
  phone: string | null;
  status: PartnerStatus;
  managerMemberId: string | null;
  managerMember: PartnerManager | null;
}

// 우리 쪽 담당 직원. 정지·퇴사했어도 이름은 온다
export interface PartnerManager {
  id: string;
  status: MemberStatus;
  user: { name: string };
}

// GET /partners/:id. 담당자·장소는 비활성도 포함한다
export interface PartnerDetail extends Partner {
  email: string | null;
  taxInvoiceEmail: string | null;
  representativeName: string | null;
  businessType: string | null;
  businessItem: string | null;
  zonecode: string | null;
  address: string | null;
  addressDetail: string | null;
  roadAddress: string | null;
  jibunAddress: string | null;
  buildingName: string | null;
  defaultPaymentMethod: PaymentMethod | null;
  defaultPaymentDay: number | null;
  memo: string | null;
  createdAt: string;
  contacts: PartnerContact[];
  sites: PartnerSite[];
}

export interface PartnerContact {
  id: string;
  name: string;
  title: string | null;
  department: string | null;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
  isActive: boolean;
  memo: string | null;
}

export interface PartnerSite {
  id: string;
  name: string;
  zonecode: string | null;
  address: string | null;
  addressDetail: string | null;
  roadAddress: string | null;
  jibunAddress: string | null;
  buildingName: string | null;
  isActive: boolean;
  memo: string | null;
}

// POST /partners, PATCH /partners/:id 요청 본문. 수정할 때 null은 값을 비운다
export type PartnerInput = Record<string, unknown>;

// GET /partners
export interface PartnerList {
  items: Partner[];
  total: number;
  page: number;
  size: number;
}

// GET /partners/duplicates
export interface PartnerDuplicate {
  id: string;
  name: string;
  status: PartnerStatus;
}

export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  ACTIVE: '거래중',
  SUSPENDED: '거래중지',
  CLOSED: '폐업',
};

// 담당 직원 이름. 재직 중이 아니면 상태를 붙인다 (예: 김직원 (퇴사))
export function managerName(manager: PartnerManager) {
  return manager.status === 'ACTIVE'
    ? manager.user.name
    : `${manager.user.name} (${MEMBER_STATUS_LABEL[manager.status]})`;
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CMS: '자동이체(CMS)',
  BANK_TRANSFER: '계좌이체',
  CARD: '카드',
  CASH: '현금',
};

// 등록 화면에서 입력 중인 담당자 한 명. key는 행을 지우거나 대표를 고를 때 쓰는 화면용 id
export interface ContactDraft {
  key: number;
  name: string;
  title: string;
  department: string;
  phone: string;
  email: string;
}

// 담당자 이름 칸의 name. 폼 오류를 칸별로 찾을 때 쓴다
export function contactNameKey(key: number) {
  return `contactName-${key}`;
}

export function emptyContact(key: number): ContactDraft {
  return { key, name: '', title: '', department: '', phone: '', email: '' };
}
