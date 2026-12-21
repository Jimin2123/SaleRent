// 품목·품목 분류 API 응답 타입과 화면에 쓰는 이름표

export type ProductType = 'EQUIPMENT' | 'CONSUMABLE' | 'SERVICE';
export type TrackingType = 'SERIAL' | 'QUANTITY' | 'NONE';
export type ProductStatus = 'ACTIVE' | 'DISCONTINUED';

export interface ProductCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  parentId: string | null;
}

// GET /product-categories. 대분류마다 중분류가 묶여 온다 (사용 중지 포함)
export interface ProductCategoryTree extends ProductCategory {
  children: ProductCategory[];
}

export interface Product {
  id: string;
  code: string;
  name: string;
  spec: string | null;
  productType: ProductType;
  trackingType: TrackingType;
  unit: string;
  isRentable: boolean;
  isSellable: boolean;
  defaultSalePrice: number | null;
  status: ProductStatus;
  memo: string | null;
  categoryId: string;
  // 중분류면 parent에 대분류가 온다
  category: { id: string; name: string; parent: { id: string; name: string } | null };
}

// GET /products
export interface ProductList {
  items: Product[];
  total: number;
  page: number;
  size: number;
}

// POST /products, PATCH /products/:id 요청 본문. 수정할 때 null은 값을 비운다
export type ProductInput = Record<string, unknown>;

export const PRODUCT_TYPE_LABEL: Record<ProductType, string> = {
  EQUIPMENT: '장비',
  CONSUMABLE: '소모품',
  SERVICE: '서비스',
};

export const TRACKING_TYPE_LABEL: Record<TrackingType, string> = {
  SERIAL: '한 대씩',
  QUANTITY: '수량',
  NONE: '실물 없음',
};

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  ACTIVE: '판매중',
  DISCONTINUED: '단종',
};

// 예: 복합기 > 컬러
export function categoryPath(category: Product['category']) {
  return category.parent ? `${category.parent.name} > ${category.name}` : category.name;
}
