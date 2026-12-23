import type { SaleAmounts } from '../interfaces/sale.interface.js';

// 금액 칸(Int)에 담을 수 있는 가장 큰 값
export const MAX_AMOUNT = 2_147_483_647;

// 판매 금액. 단가에 부가세가 들어 있으면 합계에서 부가세를 떼고, 아니면 더한다. 부가세의 원 단위 미만은 버린다
export function calculateSaleAmounts(itemsTotal: number, vatIncluded: boolean): SaleAmounts {
  if (vatIncluded) {
    const vatAmount = Math.floor(itemsTotal / 11);
    return { supplyAmount: itemsTotal - vatAmount, vatAmount, totalAmount: itemsTotal };
  }
  const vatAmount = Math.floor(itemsTotal / 10);
  return { supplyAmount: itemsTotal, vatAmount, totalAmount: itemsTotal + vatAmount };
}
