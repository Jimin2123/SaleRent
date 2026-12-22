// 미수·입금 API 응답 타입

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
