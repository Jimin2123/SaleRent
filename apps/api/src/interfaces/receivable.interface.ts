// 확정했지만 다 받지 못한 청구서
export interface UnpaidInvoice {
  id: string;
  month: Date;
  dueDate: Date;
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
  // 결제 기한이 지났는지. 기한 당일은 지나지 않은 것으로 본다
  isOverdue: boolean;
}

export interface ReceivableAmounts {
  unpaidAmount: number;
  // 그중 결제 기한이 지난 금액
  overdueAmount: number;
}

// 받을 돈이 있는 거래처 한 줄
export type ReceivableItem = ReceivableAmounts & {
  partner: { id: string; name: string };
  invoiceCount: number;
  // 가장 오래된 결제 기한
  oldestDueDate: Date;
  // 받았지만 아직 청구서에 쓰지 않은 돈. unpaidAmount에서 빼지 않은 값
  unusedAmount: number;
};

// 금액은 상태로 거르기 전의 합계
export type ReceivableList = ReceivableAmounts & {
  items: ReceivableItem[];
  total: number;
  page: number;
  size: number;
};

export type ReceivableDetail = ReceivableAmounts & {
  partner: { id: string; name: string };
  unusedAmount: number;
  // 청구한 달이 오래된 순
  invoices: UnpaidInvoice[];
};
