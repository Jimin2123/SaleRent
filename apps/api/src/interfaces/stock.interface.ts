import type { StockMovement } from '../generated/prisma/client.js';
import type { ProductStatus, ProductUnit } from '../generated/prisma/enums.js';

// 재고 현황 한 줄: 수량으로 관리하는 품목과 지금 수량 (입출고가 없으면 0)
export interface StockItem {
  product: {
    id: string;
    name: string;
    spec: string | null;
    unit: ProductUnit;
    status: ProductStatus;
    category: { id: string; name: string; parent: { id: string; name: string } | null };
  };
  quantity: number;
}

export interface StockList {
  items: StockItem[];
  total: number;
  page: number;
  size: number;
}

// 입출고 이력 한 줄. 처리한 직원은 정지·퇴사했어도 이름을 보여 준다
export type StockMovementItem = StockMovement & { actorMember: { id: string; user: { name: string } } };

export interface StockMovementList {
  items: StockMovementItem[];
  total: number;
  page: number;
  size: number;
}
