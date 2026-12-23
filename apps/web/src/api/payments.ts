// 미수·입금 API 응답 타입

import type { PaymentMethod } from '@/api/partners';
import { parseAmount } from '@/api/rentalContracts';
import { formatWon } from '@/utils/format';
import { monthLabel } from '@/utils/month';

// GET /receivables 항목. 받을 돈이 있는 거래처 한 줄
export interface ReceivableItem {
  partner: { id: string; name: string };
  invoiceCount: number;
  saleCount: number;
  oldestDueDate: string;
  unpaidAmount: number;
  // 그중 결제 기한이 지난 금액
  overdueAmount: number;
  // 받았지만 아직 청구서나 판매에 쓰지 않은 돈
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

// 다 받지 못한 청구서나 판매
interface UnpaidDocument {
  id: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  isOverdue: boolean;
}

// GET /receivables/:partnerId
export interface ReceivableDetail {
  partner: { id: string; name: string };
  unpaidAmount: number;
  overdueAmount: number;
  unusedAmount: number;
  // 청구한 달이 오래된 순
  invoices: (UnpaidDocument & { month: string })[];
  // 등록한 순
  sales: (UnpaidDocument & { saleNo: string; soldOn: string })[];
}

// 받은 돈을 쓰는 곳. API에 보내는 모양
type AllocationTarget = { invoiceId: string } | { saleId: string };

// 받은 돈을 쓸 수 있는 청구서나 판매. unpaidAmount까지 쓸 수 있다
export interface AllocatableDocument {
  id: string;
  label: string;
  unpaidAmount: number;
  isOverdue?: boolean;
  target: AllocationTarget;
}

// 청구서·판매 id별로 입력한 금액
export type AllocationValues = Record<string, string>;

const invoiceLabel = (month: string) => monthLabel(month.slice(0, 7));
const saleLabel = (saleNo: string) => `판매 ${saleNo}`;

// 받을 청구서와 판매를 결제 기한이 빠른 순으로. 기한이 같으면 청구서가 먼저 (API가 채우는 순서와 같다)
export function unpaidDocuments({ invoices, sales }: ReceivableDetail): AllocatableDocument[] {
  return [
    ...invoices.map((invoice) => ({
      ...invoice,
      label: invoiceLabel(invoice.month),
      target: { invoiceId: invoice.id },
    })),
    ...sales.map((sale) => ({ ...sale, label: saleLabel(sale.saleNo), target: { saleId: sale.id } })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

// 받은 돈을 앞에서부터 차례로 채운 입력값
export function fillInOrder(amount: number, documents: AllocatableDocument[]): AllocationValues {
  let left = amount;
  const values: AllocationValues = {};
  for (const { id, unpaidAmount } of documents) {
    const used = Math.min(left, unpaidAmount);
    left -= used;
    values[id] = used > 0 ? used.toLocaleString('ko-KR') : '';
  }
  return values;
}

// 입력한 금액을 읽어 보낼 내용과 칸별 금액·오류, 남는 돈을 구한다. 빈 칸과 0원은 보내지 않는다
export function readAllocations(amount: number, documents: AllocatableDocument[], values: AllocationValues) {
  const errors: Record<string, string> = {};
  const used: Record<string, number> = {};
  const allocations: (AllocationTarget & { amount: number })[] = [];
  for (const { id, unpaidAmount, target } of documents) {
    const value = parseAmount(values[id] ?? '') ?? 0;
    if (Number.isNaN(value)) errors[id] = '0 이상 정수로 입력하세요 (9자리까지)';
    else if (value > unpaidAmount) errors[id] = `${formatWon(unpaidAmount)}까지 쓸 수 있어요`;
    else if (value > 0) {
      used[id] = value;
      allocations.push({ ...target, amount: value });
    }
  }
  const unusedAmount = amount - allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
  return { allocations, used, errors, unusedAmount, isValid: Object.keys(errors).length === 0 && unusedAmount >= 0 };
}

type Actor = { id: string; user: { name: string } };

// 받은 돈을 쓴 청구서나 판매
type PaymentAllocation = { amount: number } & (
  | { invoiceId: string; month: string; saleId: null; saleNo: null }
  | { invoiceId: null; month: null; saleId: string; saleNo: string }
);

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
  // 청구한 달이 오래된 청구서부터, 그다음 판매
  allocations: PaymentAllocation[];
  // 쓰지 않고 남은 돈. 취소했으면 0
  unusedAmount: number;
}

export interface PaymentList {
  items: Payment[];
  total: number;
  page: number;
  size: number;
}

// 입금을 쓴 곳의 id와 이름
export function allocatedDocument(allocation: PaymentAllocation) {
  return allocation.invoiceId !== null
    ? {
        id: allocation.invoiceId,
        label: invoiceLabel(allocation.month),
        target: { invoiceId: allocation.invoiceId },
      }
    : { id: allocation.saleId, label: saleLabel(allocation.saleNo), target: { saleId: allocation.saleId } };
}

// 이미 기록한 입금을 다시 나눠 쓸 수 있는 청구서와 판매. 이 입금이 채운 금액은 되돌려 놓고 센다
// 이 입금으로 다 받은 것은 미수 목록에 없어 입금 내역에서 가져와 앞에 둔다
export function allocatableDocuments(payment: Payment, receivable: ReceivableDetail): AllocatableDocument[] {
  const used = payment.allocations.map((allocation) => ({
    ...allocatedDocument(allocation),
    unpaidAmount: allocation.amount,
  }));
  const usedBy = new Map(used.map(({ id, unpaidAmount }) => [id, unpaidAmount]));
  const unpaid = unpaidDocuments(receivable).map((document) => ({
    ...document,
    unpaidAmount: document.unpaidAmount + (usedBy.get(document.id) ?? 0),
  }));
  return [...used.filter(({ id }) => !unpaid.some((document) => document.id === id)), ...unpaid];
}
