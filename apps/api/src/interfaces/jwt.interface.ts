export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

// 액세스 토큰은 본문으로, 리프레시 토큰은 자바스크립트가 읽을 수 없는 쿠키로만 준다
export interface AccessTokenResult {
  accessToken: string;
}
