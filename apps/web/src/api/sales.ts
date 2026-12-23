// 판매 API 응답 타입과 화면에 쓰는 이름표

import type { PaymentMethod } from '@/api/partners';
import { PRODUCT_UNIT_LABEL, type ProductUnit } from '@/api/products';
import { parseAmount } from '@/api/rentalContracts';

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

// GET /sales/sellables 항목. 한 대씩 관리하는 품목은 장비마다, 나머지는 품목마다 한 줄
export interface SellableItem {
  id: string;
  name: string;
  spec: string | null;
  unit: ProductUnit;
  defaultSalePrice: number | null;
  asset: { assetNo: string; serialNo: string | null } | null;
  // 수량으로 관리하지 않으면 null
  stock: number | null;
}

// 등록 화면에 담은 품목이나 장비. 금액과 수량은 입력한 글자 그대로
export interface SaleItemDraft {
  item: SellableItem;
  quantity: string;
  unitPrice: string;
}

// 담을 때 단가는 품목의 기본 판매가로 채운다
export function toSaleItemDraft(item: SellableItem): SaleItemDraft {
  return { item, quantity: '1', unitPrice: String(item.defaultSalePrice ?? '') };
}

// 한 줄의 금액. 아직 계산할 수 없으면 0
export function draftAmount({ quantity, unitPrice }: SaleItemDraft) {
  return (parseAmount(quantity) || 0) * (parseAmount(unitPrice) || 0);
}

// 판매 금액 미리 보기. 부가세의 원 단위 미만은 버린다 (API와 같은 규칙)
export function saleAmounts(itemsTotal: number, vatIncluded: boolean) {
  const vatAmount = Math.floor(itemsTotal / (vatIncluded ? 11 : 10));
  return vatIncluded
    ? { supplyAmount: itemsTotal - vatAmount, vatAmount, totalAmount: itemsTotal }
    : { supplyAmount: itemsTotal, vatAmount, totalAmount: itemsTotal + vatAmount };
}

// 판매가에서 남는 비율(%). 소수 첫째 자리까지. 판매가에 부가세가 들어 있으면 빼고 계산한다
// 두 금액 중 하나라도 없거나 잘못 적었거나 판매가가 0원이면 null
export function marginRate(salePrice: number | null, purchasePrice: number | null, vatIncluded: boolean) {
  if (!salePrice || purchasePrice === null || Number.isNaN(purchasePrice)) return null;
  const { supplyAmount } = saleAmounts(salePrice, vatIncluded);
  return Math.round(((supplyAmount - purchasePrice) / supplyAmount) * 1000) / 10;
}

export function quantityFieldName(itemId: string) {
  return `quantity-${itemId}`;
}

export function unitPriceFieldName(itemId: string) {
  return `unitPrice-${itemId}`;
}

// 칸 이름별 오류. 바로 출고하면 지금 재고까지만 팔 수 있다
export function validateSaleItems(items: SaleItemDraft[], shipLater: boolean) {
  const errors: Record<string, string> = {};
  if (items.length === 0) errors.items = '품목이나 장비를 하나 이상 담으세요';
  for (const { item, quantity, unitPrice } of items) {
    const count = parseAmount(quantity) ?? 0;
    if (!(count >= 1 && count <= MAX_QUANTITY)) errors[quantityFieldName(item.id)] = '1~100,000 사이로 입력하세요';
    else if (!shipLater && item.stock !== null && count > item.stock) {
      errors[quantityFieldName(item.id)] =
        `재고가 ${item.stock.toLocaleString('ko-KR')}${PRODUCT_UNIT_LABEL[item.unit]}뿐이에요`;
    }
    const price = parseAmount(unitPrice);
    if (price === null) errors[unitPriceFieldName(item.id)] = '단가를 입력하세요. 무상이면 0';
    else if (Number.isNaN(price)) errors[unitPriceFieldName(item.id)] = '0 이상 정수로 입력하세요 (9자리까지)';
  }
  return errors;
}

// 아직 받지 못한 돈. 취소한 판매는 받을 돈이 없다
export function unpaidAmount(sale: SaleBase) {
  return sale.status === 'CANCELED' ? 0 : sale.totalAmount - sale.paidAmount;
}

const MAX_QUANTITY = 100_000;
