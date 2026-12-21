import type { Asset } from '../generated/prisma/client.js';
import type { ProductType } from '../generated/prisma/enums.js';

// 자산에 붙여 보여 주는 품목
export interface AssetProductSummary {
  id: string;
  code: string;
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
