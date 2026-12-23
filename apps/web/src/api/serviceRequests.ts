// AS 접수·방문 기록 API 응답 타입과 화면에 쓰는 이름표

import { PRODUCT_UNIT_LABEL, productLabel, type ProductUnit } from '@/api/products';
import type { MoveItem } from '@/api/rentalContracts';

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

// 방문해서 쓴 소모품
interface ServicePart {
  product: { id: string; name: string; spec: string | null; unit: ProductUnit };
  quantity: number;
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
  rentalItem: ServiceDetailItem | null;
  visits: ServiceVisit[];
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
export function rentalItemLabel({ asset, site }: ServiceRentalItem | RentedItem) {
  return [asset.assetNo, productLabel(asset.product), 'serialNo' in asset && asset.serialNo, site?.name]
    .filter(Boolean)
    .join(' · ');
}

// 예: 검정 토너 (C3530용) 2개, 드럼 1개
export function partsLabel(parts: ServicePart[]) {
  return parts
    .map(
      ({ product, quantity }) =>
        `${productLabel(product)} ${quantity.toLocaleString('ko-KR')}${PRODUCT_UNIT_LABEL[product.unit]}`,
    )
    .join(', ');
}
