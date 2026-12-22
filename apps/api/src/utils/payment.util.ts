import type { Allocation, OpenInvoice } from '../interfaces/payment.interface.js';

// 받은 돈을 앞의 청구서부터 차례로 채운다. 다 채우고 남은 돈은 쓰지 않는다
export function allocateInOrder(amount: number, invoices: OpenInvoice[]): Allocation[] {
  let left = amount;
  return invoices.flatMap(({ id, unpaidAmount }) => {
    const used = Math.min(left, unpaidAmount);
    left -= used;
    return used > 0 ? [{ invoiceId: id, amount: used }] : [];
  });
}
