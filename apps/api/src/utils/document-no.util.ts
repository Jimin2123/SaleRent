const DIGITS = 6;

// 마지막 번호 + 1 (예: RC-000001 다음은 RC-000002). 마지막 번호가 없으면 1부터
// 회사 행을 잠근 뒤 마지막 번호를 읽어야 동시에 등록해도 번호가 겹치지 않는다
export function nextDocumentNo(prefix: string, last?: string): string {
  const next = Number(last?.slice(prefix.length) ?? 0) + 1;
  return `${prefix}${String(next).padStart(DIGITS, '0')}`;
}
