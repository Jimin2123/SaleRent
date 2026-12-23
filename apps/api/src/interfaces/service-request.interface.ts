import type {
  Product,
  RentalContractItem,
  ServiceRequest,
  ServiceVisit,
  ServiceVisitPart,
} from '../generated/prisma/client.js';
import type { LastReading } from './meter-reading.interface.js';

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
  'id' | 'symptom' | 'contactName' | 'contactPhone' | 'visitDueOn' | 'status' | 'createdAt' | 'startedAt' | 'closedAt'
> & {
  partner: { id: string; name: string };
  assigneeMember: Member | null;
  // 우리가 빌려준 장비가 아니면 null
  rentalItem: ServiceRentalItem | null;
};

// 접수할 때 고를 수 있는, 거래처에 나가 있는 장비
export type RentedItem = Omit<ServiceRentalItem, 'asset'> & { asset: ServiceAsset & { serialNo: string | null } };

export interface ServiceRequestList {
  items: ServiceRequestItem[];
  total: number;
  page: number;
  size: number;
}

// 방문해서 쓴 소모품
export type ServicePart = Pick<ServiceVisitPart, 'id' | 'quantity' | 'unitPrice' | 'amount'> & {
  product: Pick<Product, 'id' | 'name' | 'spec' | 'unit'>;
};

// 받을 돈. 수리비와 소모품 값의 합계에 부가세를 더하거나 뗀 금액
type ServiceCharge = Pick<
  ServiceRequest,
  'laborFee' | 'hasVat' | 'vatIncluded' | 'supplyAmount' | 'vatAmount' | 'totalAmount' | 'dueDate'
> & {
  // 지금까지 받은 돈
  paidAmount: number;
};

// 정기점검하면서 고친 것
export type RepairRecord = Pick<ServiceRequest, 'partnerId' | 'symptom'> &
  Pick<ServiceVisit, 'visitedOn' | 'work'> & {
    rentalItemId: string;
    parts: { productId: string; quantity: number }[];
  };

export type ServiceRequestDetail = ServiceRequestItem &
  ServiceCharge & {
    actorMember: Member;
    closedByMember: Member | null;
    // 정기점검에서 만든 AS면 그 점검. 점검 기록을 지웠으면 null
    inspection: { id: string; inspectedOn: Date; contractId: string } | null;
    // 회수·교체에 필요한 값. 기본 매수가 null인 색은 카운터를 넣지 않는다
    rentalItem:
      | (ServiceRentalItem &
          Moves &
          Pick<RentalContractItem, 'monoIncluded' | 'colorIncluded' | 'terminatedAt'> & {
            // 검침한 적이 없으면 null
            lastReading: LastReading | null;
            // 대신 나간 장비. 아직 없으면 null
            replacedBy: ({ id: string; asset: ServiceAsset } & Moves) | null;
          })
      | null;
    // 방문한 날이 오래된 순
    visits: (Pick<ServiceVisit, 'id' | 'visitedOn' | 'work' | 'createdAt'> & {
      actorMember: Member;
      // 쓴 것이 없으면 빈 배열
      parts: ServicePart[];
    })[];
  };
