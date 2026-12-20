import { isAxiosError } from 'axios';

// API 오류 응답의 message를 화면에 보여 줄 문구로 바꾼다
// 검증 오류(400)는 영어 필드 메시지라 fallback을 쓴다. 입력 확인은 화면에서 먼저 한다
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError<{ message?: unknown }>(error) || !error.response) {
    return '서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요';
  }
  if (error.response.status === 429) return '요청이 너무 많습니다. 잠시 후 다시 시도하세요';
  const message = error.response.data?.message;
  if (error.response.status === 400 || typeof message !== 'string') return fallback;
  return message;
}
