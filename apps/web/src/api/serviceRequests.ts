// AS 접수·방문 기록 API 응답 타입과 화면에 쓰는 이름표

import { PRODUCT_UNIT_LABEL, productLabel, type ProductUnit } from '@/api/products';
import { parseAmount, type MoveItem } from '@/api/rentalContracts';
import { saleAmounts } from '@/api/sales';
import type { StockItem } from '@/api/stocks';

export type ServiceRequestStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELED';

interface ServiceMember {
  id: string;
  user: { name: string };
}

interface ServiceAsset {
  id: string;
  assetNo: string;
  product: { id: string; name: string; spec: string | null };
}

// 고장 난 임대 장비의 계약 줄
export interface ServiceRentalItem {
  id: string;
  contractId: string;
  asset: ServiceAsset;
  // 설치 장소. null이면 거래처 주소
  site: { id: string; name: string } | null;
}

// GET /service-requests/rented-items. 거래처에 지금 나가 있는 장비
export type RentedItem = Omit<ServiceRentalItem, 'asset'> & { asset: ServiceAsset & { serialNo: string | null } };

export interface ServiceRequestItem {
  id: string;
  symptom: string;
  contactName: string | null;
  contactPhone: string | null;
  // YYYY-MM-DDT00:00:00.000Z (날짜만 의미 있음)
  visitDueOn: string | null;
  status: ServiceRequestStatus;
  createdAt: string;
  // 진행 중이 된 때. 시작하지 않았으면 null
  startedAt: string | null;
  // 완료하거나 취소한 때. 끝나지 않았으면 null
  closedAt: string | null;
  partner: { id: string; name: string };
  assigneeMember: ServiceMember | null;
  // 우리가 빌려준 장비가 아니면 null
  rentalItem: ServiceRentalItem | null;
}

// GET /service-requests
export interface ServiceRequestList {
  items: ServiceRequestItem[];
  total: number;
  page: number;
  size: number;
}

// 쓴 소모품
export interface UsedPart {
  product: { id: string; name: string; spec: string | null; unit: ProductUnit };
  quantity: number;
}

// AS로 방문해서 쓴 소모품
interface ServicePart extends UsedPart {
  id: string;
  // 0이면 무상
  unitPrice: number;
  amount: number;
}

interface ServiceVisit {
  id: string;
  visitedOn: string;
  work: string;
  actorMember: ServiceMember;
  // 쓴 것이 없으면 빈 배열
  parts: ServicePart[];
}

// 상세의 고장 난 장비. 회수·교체에 필요한 값과 결과가 함께 온다
export type ServiceDetailItem = ServiceRentalItem &
  MoveItem & {
    // 계약에서 빠진 날
    terminatedAt: string | null;
    // 대신 나간 장비. 아직 없으면 null
    replacedBy: ({ id: string; asset: ServiceAsset } & Omit<MoveItem, 'monoIncluded' | 'colorIncluded'>) | null;
  };

// GET /service-requests/:id. 방문은 오래된 순
export interface ServiceRequestDetail extends ServiceRequestItem {
  actorMember: ServiceMember;
  closedByMember: ServiceMember | null;
  // 정기점검에서 만든 AS면 그 점검
  inspection: { id: string; inspectedOn: string; contractId: string } | null;
  rentalItem: ServiceDetailItem | null;
  visits: ServiceVisit[];
  // 수리비
  laborFee: number;
  // 부가세를 받는지
  hasVat: boolean;
  // 적은 금액에 부가세가 들어 있는지. 접수할 때의 회사 설정
  vatIncluded: boolean;
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
  paidAmount: number;
  // 완료했고 받을 돈이 있을 때만 있다
  dueDate: string | null;
}

// POST /service-requests, PATCH /service-requests/:id 요청 본문
export type ServiceRequestInput = Record<string, string | null>;

export const SERVICE_REQUEST_STATUS_LABEL: Record<ServiceRequestStatus, string> = {
  OPEN: '접수',
  IN_PROGRESS: '진행 중',
  DONE: '완료',
  CANCELED: '취소',
};

// 예: AS-00001 · 컬러 복합기 (A3) · SN-001 · 접수처
export function rentalItemLabel({ asset, site }: Pick<ServiceRentalItem | RentedItem, 'asset' | 'site'>) {
  return [asset.assetNo, productLabel(asset.product), 'serialNo' in asset && asset.serialNo, site?.name]
    .filter(Boolean)
    .join(' · ');
}

// 예: 검정 토너 (C3530용) 2개, 드럼 1개
export function partsLabel(parts: UsedPart[]) {
  return parts
    .map(
      ({ product, quantity }) =>
        `${productLabel(product)} ${quantity.toLocaleString('ko-KR')}${PRODUCT_UNIT_LABEL[product.unit]}`,
    )
    .join(', ');
}

// 방문 기록에 담은 소모품. 수량과 단가는 입력한 글자 그대로
export interface PartDraft {
  item: StockItem;
  quantity: string;
  unitPrice: string;
}

// 품목 id별 오류
export type PartErrors = Record<string, { quantity?: string; unitPrice?: string }>;

// 예: 1,200개
export function stockLabel({ quantity, product }: StockItem) {
  return `${quantity.toLocaleString('ko-KR')}${PRODUCT_UNIT_LABEL[product.unit]}`;
}

// 담은 소모품의 오류. 없으면 빈 객체
export function partErrors(parts: PartDraft[]): PartErrors {
  const errors: PartErrors = {};
  for (const { item, quantity, unitPrice } of parts) {
    const error: PartErrors[string] = {};
    const count = Number(parseAmount(quantity));
    if (!(count >= 1)) error.quantity = '1 이상 입력하세요';
    else if (count > item.quantity) error.quantity = `재고가 ${stockLabel(item)}뿐이에요`;
    const price = parseAmount(unitPrice);
    if (price === null) error.unitPrice = '단가를 입력하세요. 무상이면 0';
    else if (Number.isNaN(price)) error.unitPrice = AMOUNT_ERROR;
    if (error.quantity || error.unitPrice) errors[item.product.id] = error;
  }
  return errors;
}

// 아직 저장하지 않은 청구금액 입력. 고치지 않은 칸은 없다
export interface ChargeDraft {
  laborFee?: string;
  hasVat?: boolean;
  // 소모품 줄 id별 단가
  prices: Record<string, string>;
}

export const EMPTY_CHARGE: ChargeDraft = { prices: {} };

// 저장된 값에 입력한 값을 덮어 칸에 보여 줄 값과 합계, 오류, 보낼 내용을 구한다
export function readCharge(request: ServiceRequestDetail, draft: ChargeDraft) {
  const errors: Record<string, string> = {};
  const laborFee = draft.laborFee ?? (request.laborFee > 0 ? String(request.laborFee) : '');
  const labor = parseAmount(laborFee) ?? 0;
  if (Number.isNaN(labor)) errors.laborFee = AMOUNT_ERROR;
  const parts = request.visits.flatMap((visit) =>
    visit.parts.map((part) => {
      const unitPrice = draft.prices[part.id] ?? String(part.unitPrice);
      const price = parseAmount(unitPrice);
      if (price === null) errors[part.id] = '단가를 입력하세요. 무상이면 0';
      else if (Number.isNaN(price)) errors[part.id] = AMOUNT_ERROR;
      return {
        id: part.id,
        visitedOn: visit.visitedOn.slice(0, 10),
        label: partsLabel([part]),
        unitPrice,
        price: price || 0,
        amount: part.quantity * (price || 0),
      };
    }),
  );
  const hasVat = draft.hasVat ?? request.hasVat;
  const total = (labor || 0) + parts.reduce((sum, part) => sum + part.amount, 0);
  return {
    laborFee,
    hasVat,
    parts,
    amounts: hasVat
      ? saleAmounts(total, request.vatIncluded)
      : { supplyAmount: total, vatAmount: 0, totalAmount: total },
    errors,
    isValid: Object.keys(errors).length === 0,
    isChanged: draft.laborFee !== undefined || draft.hasVat !== undefined || Object.keys(draft.prices).length > 0,
    body: { laborFee: labor, hasVat, parts: parts.map(({ id, price }) => ({ id, unitPrice: price })) },
  };
}

// 완료한 AS에서 아직 받지 못한 돈. 완료하기 전이거나 취소했으면 받을 돈이 없다
export function unpaidCharge({ status, totalAmount, paidAmount }: ServiceRequestDetail) {
  return status === 'DONE' ? totalAmount - paidAmount : 0;
}

const AMOUNT_ERROR = '0 이상 정수로 입력하세요 (9자리까지)';
