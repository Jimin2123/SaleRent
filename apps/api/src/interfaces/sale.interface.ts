import type { Sale, SaleItem } from '../generated/prisma/client.js';
import type { ProductUnit, TrackingType } from '../generated/prisma/enums.js';

export type SaleAmounts = Pick<Sale, 'supplyAmount' | 'vatAmount' | 'totalAmount'>;

// 저장할 판매 줄. 품목과 장비를 확인한 뒤의 값
export type SaleLine = Pick<SaleItem, 'productId' | 'assetId' | 'quantity' | 'unitPrice' | 'amount' | 'sortOrder'>;

// 출고할 때 읽는 판매 줄
export type ShippableItem = Pick<SaleItem, 'productId' | 'assetId' | 'quantity'> & {
  product: { name: string; trackingType: TrackingType };
  asset: { assetNo: string } | null;
};

// 처리한 직원. 정지·퇴사했어도 이름을 보여 준다
type Actor = { id: string; user: { name: string } };

type SaleHead = Pick<
  Sale,
  | 'id'
  | 'saleNo'
  | 'status'
  | 'soldOn'
  | 'shippedOn'
  | 'vatIncluded'
  | 'supplyAmount'
  | 'vatAmount'
  | 'totalAmount'
  | 'dueDate'
  | 'paymentMethod'
  | 'memo'
  | 'createdAt'
  | 'canceledAt'
> & {
  // 거래처로 등록하지 않은 손님이면 null
  partner: { id: string; name: string } | null;
  // 받은 돈. 거래처 없는 판매는 바로 받은 것이라 합계와 같다. 취소했으면 0
  paidAmount: number;
};

export type SaleDetail = SaleHead & {
  actorMember: Actor;
  canceledByMember: Actor | null;
  // 등록한 순서
  items: (Pick<SaleItem, 'id' | 'quantity' | 'unitPrice' | 'amount'> & {
    product: { id: string; name: string; spec: string | null; unit: ProductUnit };
    asset: { id: string; assetNo: string; serialNo: string | null } | null;
  })[];
};

// 목록 한 줄. 품목은 첫 줄의 이름과 전체 줄 수만
export type SaleListItem = SaleHead & { firstItemName: string; itemCount: number };

export interface SaleList {
  items: SaleListItem[];
  total: number;
  page: number;
  size: number;
}
