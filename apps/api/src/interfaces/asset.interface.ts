import type { Asset, AssetStatusHistory } from '../generated/prisma/client.js';
import type { ProductType } from '../generated/prisma/enums.js';

// 자산에 붙여 보여 주는 품목
export interface AssetProductSummary {
  id: string;
  spec: string | null;
  name: string;
  productType: ProductType;
}

export type AssetWithProduct = Asset & {
  product: AssetProductSummary;
  purchasedFromPartner: { id: string; name: string } | null;
};

export interface AssetList {
  items: AssetWithProduct[];
  total: number;
  page: number;
  size: number;
}

// 상태 이력 한 줄. 처리한 직원은 정지·퇴사했어도 이름을 보여 준다
export type AssetHistoryItem = AssetStatusHistory & {
  actorMember: { id: string; user: { name: string } };
  // 이 줄을 되돌린 정정 이력 id (없으면 null)
  revertedBy: { id: string } | null;
};

// 자산 상태를 바꾼 문서
export interface AssetChangeSource {
  type: 'RENTAL_CONTRACT' | 'SALES_ORDER';
  id: string;
}
