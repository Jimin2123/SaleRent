// 미수·입금 API 응답 타입

import type { PaymentMethod } from '@/api/partners';
import { parseAmount } from '@/api/rentalContracts';
import { formatWon } from '@/utils/format';

// GET /receivables 항목. 받을 돈이 있는 거래처 한 줄
export interface ReceivableItem {
  partner: { id: string; name: string };
  invoiceCount: number;
  oldestDueDate: string;
  unpaidAmount: number;
  // 그중 결제 기한이 지난 금액
  overdueAmount: number;
  // 받았지만 아직 청구서에 쓰지 않은 돈
  unusedAmount: number;
}

// 금액은 상태로 거르기 전의 합계
export interface ReceivableList {
  items: ReceivableItem[];
  total: number;
  page: number;
  size: number;
  unpaidAmount: number;
  overdueAmount: number;
}

// GET /receivables/:partnerId
export interface ReceivableDetail {
  partner: { id: string; name: string };
  unpaidAmount: number;
  overdueAmount: number;
  unusedAmount: number;
  // 다 받지 못한 청구서. 청구한 달이 오래된 순
  invoices: {
    id: string;
    month: string;
    dueDate: string;
    totalAmount: number;
    paidAmount: number;
    unpaidAmount: number;
    isOverdue: boolean;
  }[];
}

// 받은 돈을 쓸 수 있는 청구서. unpaidAmount까지 쓸 수 있다
export type AllocatableInvoice = Pick<ReceivableDetail['invoices'][number], 'id' | 'month' | 'unpaidAmount'> & {
  isOverdue?: boolean;
};

// 청구서 id별로 입력한 금액
export type AllocationValues = Record<string, string>;

// 받은 돈을 앞의 청구서부터 차례로 채운 입력값
export function fillInOrder(amount: number, invoices: AllocatableInvoice[]): AllocationValues {
  let left = amount;
  const values: AllocationValues = {};
  for (const { id, unpaidAmount } of invoices) {
    const used = Math.min(left, unpaidAmount);
    left -= used;
    values[id] = used > 0 ? used.toLocaleString('ko-KR') : '';
  }
  return values;
}

// 입력한 금액을 읽어 보낼 내용과 칸별 오류, 남는 돈을 구한다. 빈 칸과 0원은 보내지 않는다
export function readAllocations(amount: number, invoices: AllocatableInvoice[], values: AllocationValues) {
  const errors: Record<string, string> = {};
  const allocations: { invoiceId: string; amount: number }[] = [];
  for (const { id, unpaidAmount } of invoices) {
    const value = parseAmount(values[id] ?? '') ?? 0;
    if (Number.isNaN(value)) errors[id] = '0 이상 정수로 입력하세요 (9자리까지)';
    else if (value > unpaidAmount) errors[id] = `${formatWon(unpaidAmount)}까지 쓸 수 있어요`;
    else if (value > 0) allocations.push({ invoiceId: id, amount: value });
  }
  const unusedAmount = amount - allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
  return { allocations, errors, unusedAmount, isValid: Object.keys(errors).length === 0 && unusedAmount >= 0 };
}

type Actor = { id: string; user: { name: string } };

// GET /payments 항목. 거래처에게 받은 돈 한 번
export interface Payment {
  id: string;
  receivedOn: string;
  amount: number;
  method: PaymentMethod;
  memo: string | null;
  canceledAt: string | null;
  partner: { id: string; name: string };
  bankAccount: { id: string; bankName: string; accountNumber: string; alias: string | null } | null;
  actorMember: Actor;
  canceledByMember: Actor | null;
  // 청구한 달이 오래된 순
  allocations: { invoiceId: string; month: string; amount: number }[];
  // 청구서에 쓰지 않고 남은 돈. 취소했으면 0
  unusedAmount: number;
}

export interface PaymentList {
  items: Payment[];
  total: number;
  page: number;
  size: number;
}

// 이미 기록한 입금을 다시 나눠 쓸 수 있는 청구서. 이 입금이 채운 금액은 되돌려 놓고 센다
// 이 입금으로 다 받은 청구서는 미수 목록에 없어 입금 내역에서 가져온다
export function allocatableInvoices(payment: Payment, receivable: ReceivableDetail): AllocatableInvoice[] {
  const usedBy = new Map(payment.allocations.map(({ invoiceId, amount }) => [invoiceId, amount]));
  const unpaid = receivable.invoices.map((invoice) => ({
    ...invoice,
    unpaidAmount: invoice.unpaidAmount + (usedBy.get(invoice.id) ?? 0),
  }));
  const paid = payment.allocations
    .filter(({ invoiceId }) => !unpaid.some((invoice) => invoice.id === invoiceId))
    .map(({ invoiceId, month, amount }) => ({ id: invoiceId, month, unpaidAmount: amount }));
  return [...paid, ...unpaid].sort((a, b) => a.month.localeCompare(b.month));
}
