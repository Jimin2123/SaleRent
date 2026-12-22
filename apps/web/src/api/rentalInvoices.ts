// 월 청구서 API 응답 타입과 화면에 쓰는 이름표

import type { AllowanceMethod } from '@/api/rentalContracts';

// DRAFT는 지금 계약과 검침으로 계산한 값, CONFIRMED는 확정해서 고정된 값
export type RentalInvoiceStatus = 'DRAFT' | 'CONFIRMED';

interface InvoiceHead {
  partner: { id: string; name: string };
  status: RentalInvoiceStatus;
  confirmedAt: string | null;
  // 결제 기한. 확정하기 전에는 지금의 계약과 회사 설정으로 계산한 값
  dueDate: string;
  // 확정한 청구서에 받은 돈
  paidAmount: number;
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
}

export type RentalInvoiceListItem = InvoiceHead & {
  deviceCount: number;
  // 이번 달이나 지난달 검침이 빠진 장비 수. 있으면 확정할 수 없다
  missingCount: number;
};

// GET /rental-invoices
export interface RentalInvoiceList {
  items: RentalInvoiceListItem[];
  total: number;
  page: number;
  size: number;
  // 상태로 거르기 전의 거래처 수, 확정한 수, 합계 금액
  partnerCount: number;
  confirmedCount: number;
  totalAmount: number;
}

// 한 색의 매수와 초과 요금. 검침이 빠졌으면 used가 null
export interface InvoiceUsage {
  included: number;
  used: number | null;
  excess: number;
  unitFee: number;
  amount: number;
}

type CounterRange = { start: number | null; end: number | null } | null;

export interface InvoiceLine {
  itemId: string;
  assetNo: string;
  productName: string;
  siteName: string | null;
  monthlyFee: number;
  // 기본 임대료를 받는 날 수
  days: number;
  baseAmount: number;
  mono: InvoiceUsage | null;
  color: InvoiceUsage | null;
  // 달 중간에 교체했으면 앞뒤 장비가 나간 순서대로 있다. 날짜는 YYYY-MM-DD
  segments: { assetNo: string; from: string; to: string; mono: CounterRange; color: CounterRange }[];
}

export interface InvoiceContract {
  id: string;
  contractNo: string;
  allowanceMethod: AllowanceMethod;
  lines: InvoiceLine[];
  // 합산 계약의 초과 요금. 장비별 계약이면 null
  pooled: { mono: InvoiceUsage | null; color: InvoiceUsage | null } | null;
  amount: number;
}

// GET /rental-invoices/:partnerId
export type RentalInvoiceDetail = InvoiceHead & {
  month: string;
  contracts: InvoiceContract[];
  missing: { itemId: string; assetNo: string; month: string }[];
};

export const RENTAL_INVOICE_STATUS_LABEL: Record<RentalInvoiceStatus, string> = {
  DRAFT: '확정 전',
  CONFIRMED: '확정',
};

// 확정할 수 있는 청구서인지
export function isConfirmable(invoice: RentalInvoiceListItem) {
  return invoice.status === 'DRAFT' && invoice.missingCount === 0;
}

// 확정한 청구서의 돈을 얼마나 받았는지. 아직 받지 않았거나 확정 전이면 null
export function paidLabel(invoice: Pick<InvoiceHead, 'paidAmount' | 'totalAmount'>) {
  if (invoice.paidAmount === 0) return null;
  return invoice.paidAmount >= invoice.totalAmount ? '완납' : '일부 입금';
}
