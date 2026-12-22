import type { Company, Inspection, RentalContract } from '../generated/prisma/client.js';

// 새 계약에 처음 채우는 점검 주기(개월). null이면 점검하지 않는다
export type InspectionSettings = Pick<Company, 'inspectionMonths'>;

// 담당하거나 기록한 직원. 정지·퇴사했어도 이름을 보여 준다
type Member = { id: string; user: { name: string } };

type InspectionContract = Pick<RentalContract, 'id' | 'contractNo'> & { partner: { id: string; name: string } };

export interface InspectionDates {
  // 마지막으로 점검한 날. 재계약이면 이전 계약의 점검도 본다. 점검한 적이 없으면 null
  lastInspectedOn: Date | null;
  nextInspectionOn: Date;
}

// 점검하러 갈 계약
export type DueInspection = InspectionDates &
  Pick<RentalContract, 'id' | 'contractNo' | 'inspectionDay'> & {
    inspectionMonths: number;
    partner: InspectionContract['partner'] & { managerMember: Member | null };
    // 지금 나가 있는 장비 수
    itemCount: number;
  };

export interface DueInspectionList {
  items: DueInspection[];
  total: number;
  page: number;
  size: number;
}

export type InspectionItem = Pick<Inspection, 'id' | 'inspectedOn' | 'work' | 'createdAt'> & {
  contract: InspectionContract;
  actorMember: Member;
};

export interface InspectionList {
  items: InspectionItem[];
  total: number;
  page: number;
  size: number;
}
