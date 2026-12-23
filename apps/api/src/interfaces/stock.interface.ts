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
    // 원 단위. 정하지 않았으면 null
    defaultSalePrice: number | null;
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

// 재고를 쓴 기록. 지우면 같은 기록으로 되돌린다
export type StockUseSource = Required<Pick<StockChange, 'sourceType' | 'sourceId'>>;

// 재고를 바꾸고 이력에 남길 내용. sourceId는 화면에서 직접 바꾸면 없다
export type StockChange = Pick<StockMovement, 'productId' | 'quantityDelta' | 'reason' | 'sourceType' | 'memo'> & {
  sourceId?: string;
};
