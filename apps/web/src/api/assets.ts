// 자산 API 응답 타입과 화면에 쓰는 이름표

export type AssetStatus = 'AVAILABLE' | 'RENTED' | 'INSPECTING' | 'SOLD' | 'DISPOSED';

export interface Asset {
  id: string;
  assetNo: string;
  serialNo: string | null;
  status: AssetStatus;
  // YYYY-MM-DDT00:00:00.000Z (날짜만 의미 있음)
  purchasedAt: string | null;
  purchasePrice: number | null;
  purchasedFromPartnerId: string | null;
  memo: string | null;
  createdAt: string;
  productId: string;
  product: { id: string; name: string; spec: string | null };
  purchasedFromPartner: { id: string; name: string } | null;
}

// GET /assets
export interface AssetList {
  items: Asset[];
  total: number;
  page: number;
  size: number;
}

// GET /assets/:id/histories (최신순)
export interface AssetHistory {
  id: string;
  fromStatus: AssetStatus | null;
  toStatus: AssetStatus;
  reason: string | null;
  sourceType: 'MANUAL' | 'PURCHASE' | 'RENTAL_CONTRACT' | 'SALES_ORDER';
  revertsId: string | null;
  createdAt: string;
  actorMember: { id: string; user: { name: string } };
  revertedBy: { id: string } | null;
}

// POST /assets, PATCH /assets/:id 요청 본문. 수정할 때 null은 값을 비운다
export type AssetInput = Record<string, unknown>;

export const ASSET_STATUS_LABEL: Record<AssetStatus, string> = {
  AVAILABLE: '대기',
  RENTED: '임대중',
  INSPECTING: '점검중',
  SOLD: '판매완료',
  DISPOSED: '폐기',
};

// 화면에서 직접 하는 상태 변경 (API와 같은 규칙). 폐기는 매니저 이상
export interface StatusAction {
  to: AssetStatus;
  label: string;
  managerOnly: boolean;
}

export const STATUS_ACTIONS: Partial<Record<AssetStatus, StatusAction[]>> = {
  AVAILABLE: [
    { to: 'INSPECTING', label: '점검 시작', managerOnly: false },
    { to: 'DISPOSED', label: '폐기', managerOnly: true },
  ],
  INSPECTING: [
    { to: 'AVAILABLE', label: '점검 완료', managerOnly: false },
    { to: 'DISPOSED', label: '폐기', managerOnly: true },
  ],
};

// 정정할 수 있는 이력: 가장 최근 줄이고, 직접 변경이고, 최초 등록·정정 줄·이미 정정된 줄이 아님
export function canRevert(history: AssetHistory, index: number) {
  return (
    index === 0 &&
    history.sourceType === 'MANUAL' &&
    history.fromStatus !== null &&
    !history.revertsId &&
    !history.revertedBy
  );
}

// 날짜 칸(YYYY-MM-DD…)을 날짜만 잘라 쓴다
export function dateOnly(value: string | null) {
  return value ? value.slice(0, 10) : null;
}
