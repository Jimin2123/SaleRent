// api가 지원하는 소셜 로그인 제공자. id는 api 주소(/auth/social/:provider)에 쓰는 이름
export const SOCIAL_PROVIDERS = [
  { id: 'google', label: 'Google' },
  { id: 'kakao', label: 'Kakao' },
  { id: 'naver', label: 'Naver' },
] as const;

export type SocialProviderId = (typeof SOCIAL_PROVIDERS)[number]['id'];

// api가 소셜 로그인 실패로 /login?error=코드 로 돌려보낼 때의 코드별 문구
export const SOCIAL_LOGIN_ERRORS: Record<string, string> = {
  social_failed: '소셜 로그인에 실패했습니다. 다시 시도하세요',
  email_exists: '이미 가입된 이메일입니다. 원래 방법으로 로그인하세요',
  account_unavailable: '로그인할 수 없는 계정입니다',
};

// 로그인은 api가 제공자로 리다이렉트하며 시작한다. fetch가 아니라 페이지 이동이라 CSP connect-src와 상관없다
export function startSocialLogin(provider: SocialProviderId): void {
  window.location.assign(`${import.meta.env.VITE_API_URL}/auth/social/${provider}`);
}

export function socialProviderLabel(provider: string): string {
  return SOCIAL_PROVIDERS.find((p) => p.id === provider.toLowerCase())?.label ?? provider;
}

// api가 계정 연결 실패로 /settings/accounts?error=코드 로 돌려보낼 때의 코드별 문구
export const SOCIAL_LINK_ERRORS: Record<string, string> = {
  link_failed: '계정 연결에 실패했습니다. 다시 시도하세요',
  account_in_use: '이 소셜 계정은 다른 사용자에 연결되어 있습니다',
  already_linked: '같은 종류의 소셜 계정이 이미 연결되어 있습니다',
};
