// 거래처 API 응답 타입과 화면에 쓰는 이름표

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
}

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

export function emptyContact(key: number): ContactDraft {
  return { key, name: '', title: '', department: '', phone: '', email: '' };
}
