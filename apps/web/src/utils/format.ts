// 숫자 10자리를 123-45-67890 형태로 나눈다 (입력 중이면 있는 만큼만)
export function formatBusinessRegistrationNo(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5, 10)].filter(Boolean).join('-');
}

// 전화번호에 -를 넣는다 (입력 중이면 있는 만큼만)
// 02 지역번호는 2자리, 15xx·16xx·18xx 대표번호는 4-4, 나머지(010, 031, 070 등)는 3자리 국번
export function formatPhoneNumber(value: string) {
  const d = value.replace(/\D/g, '');
  if (d.startsWith('02')) return splitDigits(d.slice(0, 10), [2, d.length > 9 ? 4 : 3, 4]);
  if (/^1[5-9]/.test(d)) return splitDigits(d.slice(0, 8), [4, 4]);
  return splitDigits(d.slice(0, 11), [3, d.length > 10 ? 4 : 3, 4]);
}

function splitDigits(digits: string, sizes: number[]) {
  const parts: string[] = [];
  let start = 0;
  for (const size of sizes) {
    parts.push(digits.slice(start, start + size));
    start += size;
  }
  return parts.filter(Boolean).join('-');
}

// 입력한 숫자에 천 단위 쉼표를 넣는다 (예: 150000 → 150,000)
// 숫자가 아닌 글자가 섞이면 그대로 둔다. 지우면 '5만원'이 5원으로 바뀌어 저장될 수 있다
export function formatAmount(value: string) {
  const digits = value.replace(/,/g, '');
  if (!/^\d+$/.test(digits)) return value;
  return digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',');
}

// 원 단위 금액에 천 단위 쉼표와 '원'을 붙인다 (예: 1,500,000원)
export function formatWon(amount: number) {
  return `${amount.toLocaleString('ko-KR')}원`;
}

// 기본 매수와 초과 단가 (예: 3,000장 / 10원). 검침하지 않는 카운터는 —
export function feeText(included: number | null, unitFee: number | null) {
  if (included === null || unitFee === null) return '—';
  return `${included.toLocaleString('ko-KR')}장 / ${formatWon(unitFee)}`;
}
