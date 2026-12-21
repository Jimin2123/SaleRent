import type { Product, ProductCategory } from '../generated/prisma/client.js';
import type { ProductType, TrackingType } from '../generated/prisma/enums.js';

// 대분류와 그 밑 중분류
export type ProductCategoryTree = ProductCategory & { children: ProductCategory[] };

// 품목에 붙여 보여 주는 분류 (중분류면 대분류 이름도)
export interface ProductCategorySummary {
  id: string;
  name: string;
  parent: { id: string; name: string } | null;
}

export type ProductWithCategory = Product & { category: ProductCategorySummary };

export interface ProductList {
  items: ProductWithCategory[];
  total: number;
  page: number;
  size: number;
}

// DB CHECK와 같은 규칙을 미리 확인할 때 쓰는 값
export interface ProductUsage {
  productType: ProductType;
  trackingType: TrackingType;
  isRentable: boolean;
  isSellable: boolean;
}
