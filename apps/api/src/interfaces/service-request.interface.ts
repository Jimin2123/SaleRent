import type { RentalContractItem, ServiceRequest, ServiceVisit } from '../generated/prisma/client.js';

// 담당하거나 처리한 직원. 정지·퇴사했어도 이름을 보여 준다
type Member = { id: string; user: { name: string } };

type ServiceAsset = { id: string; assetNo: string; product: { id: string; name: string; spec: string | null } };

// 고장 난 임대 장비의 계약 줄
interface ServiceRentalItem {
  id: string;
  contractId: string;
  asset: ServiceAsset;
  // 설치 장소. null이면 거래처 주소
  site: { id: string; name: string } | null;
}

// 나가고 돌아온 날과 그때의 카운터
type Moves = Pick<
  RentalContractItem,
  'dispatchedAt' | 'monoStart' | 'colorStart' | 'returnedAt' | 'monoEnd' | 'colorEnd'
>;

export type ServiceRequestItem = Pick<
  ServiceRequest,
  'id' | 'symptom' | 'contactName' | 'contactPhone' | 'visitDueOn' | 'status' | 'createdAt' | 'closedAt'
> & {
  partner: { id: string; name: string };
  assigneeMember: Member | null;
  // 우리가 빌려준 장비가 아니면 null
  rentalItem: ServiceRentalItem | null;
};

export interface ServiceRequestList {
  items: ServiceRequestItem[];
  total: number;
  page: number;
  size: number;
}

export type ServiceRequestDetail = ServiceRequestItem & {
  actorMember: Member;
  closedByMember: Member | null;
  // 회수·교체에 필요한 값. 기본 매수가 null인 색은 카운터를 넣지 않는다
  rentalItem:
    | (ServiceRentalItem &
        Moves &
        Pick<RentalContractItem, 'monoIncluded' | 'colorIncluded' | 'terminatedAt'> & {
          // 대신 나간 장비. 아직 없으면 null
          replacedBy: ({ id: string; asset: ServiceAsset } & Moves) | null;
        })
    | null;
  // 방문한 날이 오래된 순
  visits: (Pick<ServiceVisit, 'id' | 'visitedOn' | 'work' | 'createdAt'> & { actorMember: Member })[];
};
