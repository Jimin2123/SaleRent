// 품목·품목 분류 API 응답 타입과 화면에 쓰는 이름표

export type ProductType = 'EQUIPMENT' | 'CONSUMABLE' | 'SERVICE';
export type TrackingType = 'SERIAL' | 'QUANTITY' | 'NONE';
export type ProductStatus = 'ACTIVE' | 'DISCONTINUED';
export type ProductUnit = 'DEVICE' | 'PIECE' | 'BOX' | 'SET' | 'ROLL' | 'PACK' | 'REAM' | 'TIME';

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
  name: string;
  spec: string | null;
  productType: ProductType;
  trackingType: TrackingType;
  unit: ProductUnit;
  isRentable: boolean;
  isSellable: boolean;
  defaultSalePrice: number | null;
  // 마지막으로 산 단가. 부가세를 뺀 금액
  lastPurchasePrice: number | null;
  status: ProductStatus;
  memo: string | null;
  categoryId: string;
  category: CategorySummary;
}

// 품목에 붙어 오는 분류. 중분류면 parent에 대분류가 온다 (GET /product-categories/search도 이 모양)
export interface CategorySummary {
  id: string;
  name: string;
  parent: { id: string; name: string } | null;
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

// 셀렉트 박스에 이 순서로 나온다
export const PRODUCT_UNIT_LABEL: Record<ProductUnit, string> = {
  DEVICE: '대',
  PIECE: '개',
  BOX: '박스',
  SET: '세트',
  ROLL: '롤',
  PACK: '팩',
  REAM: '권',
  TIME: '회',
};

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  ACTIVE: '판매중',
  DISCONTINUED: '단종',
};

// 예: 컬러 복합기 (A3 / 35ppm). 규격이 없으면 이름만
export function productLabel(product: { name: string; spec: string | null }) {
  return product.spec ? `${product.name} (${product.spec})` : product.name;
}

// 예: 복합기 > 컬러
export function categoryPath(category: CategorySummary) {
  return category.parent ? `${category.parent.name} > ${category.name}` : category.name;
}
