// 숫자 10자리를 123-45-67890 형태로 나눈다 (입력 중이면 있는 만큼만)
export function formatBusinessRegistrationNo(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5, 10)].filter(Boolean).join('-');
}
