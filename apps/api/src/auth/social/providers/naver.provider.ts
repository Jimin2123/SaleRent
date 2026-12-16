import type { ConfigService } from '@nestjs/config';

import type { NaverUserInfo, SocialProfile } from '../../../interfaces/social.interface.js';
import { OAuthProvider } from './oauth.provider.js';

// https://developers.naver.com/docs/login/api/api.md, https://developers.naver.com/docs/login/profile/profile.md
// PKCE는 공식 문서에 없어서 쓰지 않는다. 대신 토큰 요청에 state를 함께 보내야 한다
export class NaverProvider extends OAuthProvider {
  // 네이버 계정 자체의 주소. 네이버는 이메일 확인 여부를 주지 않아서 이 도메인만 확인된 이메일로 본다
  private static readonly OWN_EMAIL_DOMAIN = '@naver.com';

  readonly provider = 'NAVER' as const;

  constructor(config: ConfigService) {
    super(config, 'NAVER');
  }

  protected authorizeParams(state: string, codeChallenge: string): Record<string, string> {
    const { code_challenge: _c, code_challenge_method: _m, ...params } = super.authorizeParams(state, codeChallenge);
    return params;
  }

  protected tokenParams(code: string, codeVerifier: string, state: string): Record<string, string> {
    const { code_verifier: _v, ...params } = super.tokenParams(code, codeVerifier, state);
    return { ...params, state };
  }

  protected toProfile(userinfo: unknown): SocialProfile {
    const info = userinfo as NaverUserInfo;
    // id는 앱마다 회원별로 고유하다. 없으면 어떤 계정인지 알 수 없으므로 로그인시키지 않는다
    if (info.resultcode !== '00' || !info.response?.id) throw new Error('네이버 프로필에 id가 없습니다');
    const { id, email, name, nickname } = info.response;
    const lowerEmail = email?.toLowerCase() ?? null;
    return {
      provider: this.provider,
      providerUserId: id,
      email: lowerEmail,
      // 외부 메일로 바꾼 주소는 확인 여부를 알 수 없어 확인되지 않은 것으로 본다
      emailVerified: lowerEmail?.endsWith(NaverProvider.OWN_EMAIL_DOMAIN) ?? false,
      name: name ?? nickname ?? null,
    };
  }
}
