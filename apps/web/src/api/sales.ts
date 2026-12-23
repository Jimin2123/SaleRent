// 판매 API 응답 타입과 화면에 쓰는 이름표

import type { PaymentMethod } from '@/api/partners';
import type { ProductUnit } from '@/api/products';

export type SaleStatus = 'WAITING' | 'SHIPPED' | 'CANCELED';

export const SALE_STATUS_LABEL: Record<SaleStatus, string> = {
  WAITING: '출고 전',
  SHIPPED: '출고 완료',
  CANCELED: '취소',
};

interface SaleBase {
  id: string;
  saleNo: string;
  status: SaleStatus;
  // YYYY-MM-DDT00:00:00.000Z (날짜만 의미 있음)
  soldOn: string;
  shippedOn: string | null;
  // 단가에 부가세가 들어 있는지
  vatIncluded: boolean;
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
  // 거래처가 없으면 null
  dueDate: string | null;
  // 거래처 없이 바로 받은 방법
  paymentMethod: PaymentMethod | null;
  memo: string | null;
  createdAt: string;
  canceledAt: string | null;
  // 거래처로 등록하지 않은 손님이면 null
  partner: { id: string; name: string } | null;
  paidAmount: number;
}

// GET /sales
export interface SaleList {
  items: (SaleBase & { firstItemName: string; itemCount: number })[];
  total: number;
  page: number;
  size: number;
}

type Actor = { id: string; user: { name: string } };

// GET /sales/:id
export interface SaleDetail extends SaleBase {
  actorMember: Actor;
  canceledByMember: Actor | null;
  items: {
    id: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    product: { id: string; name: string; spec: string | null; unit: ProductUnit };
    asset: { id: string; assetNo: string; serialNo: string | null } | null;
  }[];
}

// 아직 받지 못한 돈. 취소한 판매는 받을 돈이 없다
export function unpaidAmount(sale: SaleBase) {
  return sale.status === 'CANCELED' ? 0 : sale.totalAmount - sale.paidAmount;
}
