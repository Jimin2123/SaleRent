// 로그인 정책 값 (요구사항 NFR-03, NFR-04)
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15분
export const REFRESH_TOKEN_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14일

export const MAX_FAILED_LOGIN = 5; // 연속 실패 허용 횟수
export const LOCK_DURATION_MS = 15 * 60 * 1000; // 잠금 시간 15분

// Refresh Token 쿠키. /auth 아래 요청에만 실려 가도록 path를 좁힌다
export const REFRESH_COOKIE_NAME = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/auth';

export const AUTH_ERROR = {
  INVALID_CREDENTIALS: '이메일 또는 비밀번호가 올바르지 않습니다',
  USER_SUSPENDED: '정지된 계정입니다. 관리자에게 문의하세요',
  ACCOUNT_LOCKED: '로그인 실패가 반복되어 계정이 잠겼습니다. 잠시 후 다시 시도하세요',
  INVALID_REFRESH_TOKEN: '로그인이 만료되었습니다. 다시 로그인하세요',
  INVALID_ACCESS_TOKEN: '인증이 필요합니다',
  COMPANY_NOT_AVAILABLE: '선택할 수 없는 사업자입니다',
} as const;
