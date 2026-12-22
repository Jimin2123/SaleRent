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
