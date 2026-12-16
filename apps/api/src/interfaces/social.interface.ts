import type { AuthProvider } from '../generated/prisma/enums.js';

// 제공자에서 받아 온 프로필. 이메일·이름은 제공자나 동의 항목에 따라 비어 있을 수 있다
export interface SocialProfile {
  provider: AuthProvider;
  providerUserId: string;
  email: string | null;
  // 제공자가 이메일 소유를 확인했는지. 확인된 이메일만 기존 계정과 비교한다
  emailVerified: boolean;
  name: string | null;
}

export interface SocialProvider {
  readonly provider: AuthProvider;
  // 제공자 로그인 화면 주소
  authorizeUrl(state: string, codeChallenge: string): string;
  // 콜백으로 받은 code를 프로필로 바꾼다. state는 토큰 요청에 state를 요구하는 제공자(네이버)용
  fetchProfile(code: string, codeVerifier: string, state: string): Promise<SocialProfile>;
}

// 소셜 가입 입력 화면을 미리 채울 값. 이메일은 제공자가 확인한 것만 준다
export interface SocialSignupPrefill {
  provider: AuthProvider;
  name: string | null;
  email: string | null;
}

// 네이버 /v1/nid/me 응답 중 쓰는 필드. resultcode '00'이 성공
export interface NaverUserInfo {
  resultcode?: string;
  response?: { id?: string; email?: string; name?: string; nickname?: string };
}

// 웹으로 돌려보낼 때 쓰는 오류 코드
export type SocialError = 'social_failed' | 'email_exists' | 'account_unavailable';

// 구글 OpenID userinfo 응답 중 쓰는 필드
export interface GoogleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

// 카카오 /v2/user/me 응답 중 쓰는 필드. 동의하지 않은 항목은 빠져서 온다
export interface KakaoUserInfo {
  id?: number;
  kakao_account?: {
    email?: string;
    is_email_valid?: boolean;
    is_email_verified?: boolean;
    name?: string;
    profile?: { nickname?: string };
  };
}
