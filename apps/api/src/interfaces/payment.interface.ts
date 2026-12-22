import type { Payment } from '../generated/prisma/client.js';

// 돈을 채울 수 있는 청구서와 아직 받지 못한 금액
export interface OpenInvoice {
  id: string;
  unpaidAmount: number;
}

// 받은 돈을 청구서 하나에 쓴 금액
export interface Allocation {
  invoiceId: string;
  amount: number;
}

// 처리한 직원. 정지·퇴사했어도 이름을 보여 준다
type Actor = { id: string; user: { name: string } };

export type PaymentItem = Pick<
  Payment,
  'id' | 'receivedOn' | 'amount' | 'method' | 'memo' | 'createdAt' | 'canceledAt'
> & {
  partner: { id: string; name: string };
  bankAccount: { id: string; bankName: string; accountNumber: string; alias: string | null } | null;
  actorMember: Actor;
  canceledByMember: Actor | null;
  // 청구한 달이 오래된 순
  allocations: { invoiceId: string; month: Date; amount: number }[];
  // 어느 청구서에도 쓰지 않고 남은 돈. 취소했으면 0
  unusedAmount: number;
};

export interface PaymentList {
  items: PaymentItem[];
  total: number;
  page: number;
  size: number;
}
