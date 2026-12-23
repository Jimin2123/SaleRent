import type { Allocation, AllocationTarget, OpenDocument } from '../interfaces/payment.interface.js';

// 받은 돈을 앞의 청구서·판매부터 차례로 채운다. 다 채우고 남은 돈은 쓰지 않는다
export function allocateInOrder(amount: number, documents: OpenDocument[]): Allocation[] {
  let left = amount;
  return documents.flatMap(({ unpaidAmount, ...target }) => {
    const used = Math.min(left, unpaidAmount);
    left -= used;
    return used > 0 ? [{ ...target, amount: used }] : [];
  });
}

// 청구서와 판매를 함께 비교할 때 쓰는 값
export function targetId({ invoiceId, saleId }: AllocationTarget): string | null | undefined {
  return invoiceId ?? saleId;
}
