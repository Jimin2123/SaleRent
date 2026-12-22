// 정기점검 API 응답 타입과 화면에 쓰는 이름표

// GET /company/inspection-settings
export interface InspectionSettings {
  // 새 계약에 처음 채우는 점검 주기(개월). null이면 점검하지 않는다
  inspectionMonths: number | null;
}

export const INSPECTION_MONTHS_ERROR = '1~60 사이 개월 수로 입력하거나 비워 두세요';

export function inspectionCycleLabel(months: number | null) {
  return months ? `${months}개월마다` : '점검 안 함';
}

// 입력 칸의 점검 주기. 비우면 null(점검 안 함), 잘못 넣었으면 NaN
export function parseInspectionMonths(text: string) {
  if (!text.trim()) return null;
  return /^([1-9]|[1-5]\d|60)$/.test(text.trim()) ? Number(text) : NaN;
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

// GET /inspections. 최근에 점검한 순
export interface InspectionList {
  items: { id: string; inspectedOn: string; work: string; actorMember: InspectionMember }[];
  total: number;
  page: number;
  size: number;
}
