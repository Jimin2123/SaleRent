// 한국 시간으로 오늘 (YYYY-MM-DD). 서버 시간대와 상관없이 같다
export function todayInKorea(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
}
