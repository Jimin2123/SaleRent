// 재고 API 응답 타입과 화면에 쓰는 이름표

import type { Product } from '@/api/products';

export type StockMovementReason =
  'PURCHASE' | 'SALE' | 'SALE_RETURN' | 'DISPOSAL' | 'ADJUSTMENT' | 'SERVICE_USE' | 'SERVICE_USE_CANCEL';

// 재고 현황 한 줄. 입출고가 없으면 수량 0
export interface StockItem {
  product: Pick<Product, 'id' | 'name' | 'spec' | 'unit' | 'status' | 'category' | 'defaultSalePrice'>;
  quantity: number;
}

// GET /stocks
export interface StockList {
  items: StockItem[];
  total: number;
  page: number;
  size: number;
}

export interface StockMovement {
  id: string;
  quantityDelta: number;
  reason: StockMovementReason;
  memo: string | null;
  createdAt: string;
  actorMember: { id: string; user: { name: string } };
}

// GET /stocks/:productId/movements (최신순)
export interface StockMovementList {
  items: StockMovement[];
  total: number;
  page: number;
  size: number;
}

export const MOVEMENT_REASON_LABEL: Record<StockMovementReason, string> = {
  PURCHASE: '입고',
  SALE: '판매 출고',
  SALE_RETURN: '판매 반품',
  DISPOSAL: '폐기',
  ADJUSTMENT: '조정',
  SERVICE_USE: 'AS·점검 사용',
  SERVICE_USE_CANCEL: 'AS·점검 사용 취소',
};

// +3, -2처럼 부호를 붙인다
export function signed(delta: number) {
  return delta > 0 ? `+${delta}` : String(delta);
}
