// 정기점검 API 응답 타입과 화면에 쓰는 이름표

import type { UsedPart } from '@/api/serviceRequests';

// GET /company/inspection-settings
export interface InspectionSettings {
  // 새 계약에 처음 채우는 점검 주기(개월). null이면 점검하지 않는다
  inspectionMonths: number | null;
}

// 고를 수 있는 점검 주기
export const INSPECTION_CYCLES = [
  { months: 1, label: '매월', hint: '' },
  { months: 2, label: '격월', hint: '2개월마다' },
  { months: 3, label: '분기', hint: '3개월마다' },
  { months: 6, label: '반기', hint: '6개월마다' },
  { months: 12, label: '매년', hint: '' },
];

// 예: 분기 15일. 날짜를 정하지 않았으면 분기
export function inspectionCycleLabel(months: number | null, day: number | null = null) {
  if (!months) return '점검 안 함';
  const cycle = INSPECTION_CYCLES.find((c) => c.months === months)?.label ?? `${months}개월마다`;
  return day ? `${cycle} ${day}일` : cycle;
}

interface InspectionMember {
  id: string;
  user: { name: string };
}

// 점검하러 갈 계약. 날짜는 YYYY-MM-DDT00:00:00.000Z (날짜만 의미 있음)
export interface DueInspection {
  id: string;
  contractNo: string;
  inspectionMonths: number;
  // 점검할 날(1~31). 정하지 않았으면 null
  inspectionDay: number | null;
  partner: { id: string; name: string; managerMember: InspectionMember | null };
  // 지금 나가 있는 장비 수
  itemCount: number;
  // 재계약이면 이전 계약의 점검도 본다. 점검한 적이 없으면 null
  lastInspectedOn: string | null;
  nextInspectionOn: string;
}

// GET /inspections/due. 다음 점검일이 빠른 순
export interface DueInspectionList {
  items: DueInspection[];
  total: number;
  page: number;
  size: number;
}

// 점검 기록 하나
export interface InspectionRecord {
  id: string;
  inspectedOn: string;
  work: string;
  actorMember: InspectionMember;
  // 점검하면서 고쳐 만든 AS. 없으면 null
  serviceRequest: { id: string; symptom: string } | null;
  // 고치지 않고 쓴 소모품. 고쳤으면 AS에 있어 빈 배열
  parts: UsedPart[];
}

// 점검하면서 고친 장비(계약 줄 id)와 증상
export interface InspectionRepair {
  rentalItemId: string;
  symptom: string;
}

// GET /inspections. 최근에 점검한 순
export interface InspectionList {
  items: InspectionRecord[];
  total: number;
  page: number;
  size: number;
}
