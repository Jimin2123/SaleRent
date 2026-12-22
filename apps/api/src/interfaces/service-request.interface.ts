import type { ServiceRequest, ServiceVisit } from '../generated/prisma/client.js';

// 담당하거나 처리한 직원. 정지·퇴사했어도 이름을 보여 준다
type Member = { id: string; user: { name: string } };

export type ServiceRequestItem = Pick<
  ServiceRequest,
  'id' | 'symptom' | 'contactName' | 'contactPhone' | 'visitDueOn' | 'status' | 'createdAt' | 'closedAt'
> & {
  partner: { id: string; name: string };
  assigneeMember: Member | null;
  // 고장 난 임대 장비의 계약 줄. 우리가 빌려준 장비가 아니면 null
  rentalItem: {
    id: string;
    contractId: string;
    asset: { id: string; assetNo: string; product: { id: string; name: string; spec: string | null } };
    // 설치 장소. null이면 거래처 주소
    site: { id: string; name: string } | null;
  } | null;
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
  // 방문한 날이 오래된 순
  visits: (Pick<ServiceVisit, 'id' | 'visitedOn' | 'work' | 'createdAt'> & { actorMember: Member })[];
};
