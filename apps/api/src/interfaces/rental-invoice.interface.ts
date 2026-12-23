import type { RentalContract, RentalContractItem, RentalMeterReading } from '../generated/prisma/client.js';
import type { AllowanceMethod, PaymentDueMonth, PaymentMethod, ProrationMethod } from '../generated/prisma/enums.js';
import type { RentalFeeChange } from './rental-contract.interface.js';

export interface BillingSettings {
  prorationMethod: ProrationMethod;
  paymentDueMonth: PaymentDueMonth;
  // 판매 단가에 부가세가 들어 있는지
  saleVatIncluded: boolean;
}

// 청구 금액을 계산할 때 읽는 계약 장비 줄
export type BillableItem = RentalContractItem & {
  contract: Pick<
    RentalContract,
    'id' | 'contractNo' | 'renewedFromId' | 'allowanceMethod' | 'prorationMethod' | 'paymentMethod' | 'paymentDay'
  >;
  asset: { assetNo: string; product: { name: string } };
  site: { name: string } | null;
  readings: Pick<RentalMeterReading, 'month' | 'mono' | 'color'>[];
  feeChanges: RentalFeeChange[];
};

// 한 색의 매수와 초과 요금
export interface InvoiceUsage {
  // 이 달의 기본 매수. 날짜로 나눴으면 나눈 값
  included: number;
  // 검침이 빠진 장비가 있으면 null
  used: number | null;
  excess: number;
  unitFee: number;
  amount: number;
}

// 장비 한 대가 그 달에 나가 있던 기간(YYYY-MM-DD, 양 끝 포함)과 카운터
export interface InvoiceSegment {
  assetNo: string;
  from: string;
  to: string;
  // 검침하지 않는 색은 null, 검침이 빠졌으면 그 값만 null
  mono: { start: number | null; end: number | null } | null;
  color: { start: number | null; end: number | null } | null;
}

// 장비 자리 하나. 달 중간에 교체했으면 앞뒤 장비를 이어 한 대로 계산한다
export interface InvoiceLine {
  // 마지막 장비의 계약 줄
  itemId: string;
  assetNo: string;
  productName: string;
  siteName: string | null;
  monthlyFee: number;
  // 기본 임대료를 받는 날 수. 한 달 치를 받으면 그 달의 날 수
  days: number;
  baseAmount: number;
  // 검침하지 않는 색은 null. 합산 계약이면 초과는 계약에서 계산해 여기서는 0
  mono: InvoiceUsage | null;
  color: InvoiceUsage | null;
  segments: InvoiceSegment[];
}

export interface RentalInvoiceContract {
  id: string;
  contractNo: string;
  allowanceMethod: AllowanceMethod;
  prorationMethod: ProrationMethod;
  paymentMethod: PaymentMethod | null;
  paymentDay: number | null;
  lines: InvoiceLine[];
  // 합산 계약의 매수 합계와 초과 요금. 장비별 계약이면 null
  pooled: { mono: InvoiceUsage | null; color: InvoiceUsage | null } | null;
  // 기본 임대료 + 초과 요금
  amount: number;
}

// 검침이 빠져 금액을 확정할 수 없는 장비와 달(YYYY-MM)
export interface MissingReading {
  itemId: string;
  assetNo: string;
  month: string;
}

export interface InvoiceAmounts {
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
}

export type CalculatedInvoice = InvoiceAmounts & { contracts: RentalInvoiceContract[]; missing: MissingReading[] };

type InvoiceHead = InvoiceAmounts & {
  partner: { id: string; name: string };
  // DRAFT는 저장된 청구서가 아니라 지금 계약과 검침으로 계산한 값
  status: 'DRAFT' | 'CONFIRMED';
  confirmedAt: Date | null;
  // 확정한 청구서에 받은 돈. 확정하기 전에는 0
  paidAmount: number;
  // 결제 기한. 확정하기 전에는 지금의 계약과 회사 설정으로 계산한 값
  dueDate: Date;
};

export type RentalInvoiceDetail = InvoiceHead & {
  // YYYY-MM
  month: string;
  contracts: RentalInvoiceContract[];
  missing: MissingReading[];
};

export type RentalInvoiceListItem = InvoiceHead & { deviceCount: number; missingCount: number };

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
