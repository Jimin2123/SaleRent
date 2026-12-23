import type { Payment } from '../generated/prisma/client.js';

// 받은 돈을 쓰는 곳. 청구서, 판매, AS 중 하나만 있다
export interface AllocationTarget {
  invoiceId?: string | null;
  saleId?: string | null;
  serviceRequestId?: string | null;
}

// 돈을 채울 수 있는 청구서, 판매, AS와 아직 받지 못한 금액
export type OpenDocument = AllocationTarget & { unpaidAmount: number };

// 받은 돈을 청구서나 판매, AS 하나에 쓴 금액
export type Allocation = AllocationTarget & { amount: number };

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
  // 청구한 달이 오래된 청구서부터, 그다음 판매, AS. 청구서면 month, 판매면 saleNo, AS면 symptom과 closedAt이 있다
  allocations: {
    invoiceId: string | null;
    month: Date | null;
    saleId: string | null;
    saleNo: string | null;
    serviceRequestId: string | null;
    symptom: string | null;
    closedAt: Date | null;
    amount: number;
  }[];
  // 어디에도 쓰지 않고 남은 돈. 취소했으면 0
  unusedAmount: number;
};

export interface PaymentList {
  items: PaymentItem[];
  total: number;
  page: number;
  size: number;
}
