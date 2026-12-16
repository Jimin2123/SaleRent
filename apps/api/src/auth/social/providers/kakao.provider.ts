import type { ConfigService } from '@nestjs/config';

import type { KakaoUserInfo, SocialProfile } from '../../../interfaces/social.interface.js';
import { OAuthProvider } from './oauth.provider.js';

// https://developers.kakao.com/docs/ko/kakaologin/rest-api
// PKCE는 공식 문서에 없어서 쓰지 않는다. 로그인 CSRF는 state로 막는다
export class KakaoProvider extends OAuthProvider {
  readonly provider = 'KAKAO' as const;

  constructor(config: ConfigService) {
    super(config, 'KAKAO');
  }

  protected authorizeParams(state: string, codeChallenge: string): Record<string, string> {
    const { code_challenge: _c, code_challenge_method: _m, ...params } = super.authorizeParams(state, codeChallenge);
    return params;
  }

  protected tokenParams(code: string, codeVerifier: string, state: string): Record<string, string> {
    const { code_verifier: _v, ...params } = super.tokenParams(code, codeVerifier, state);
    return params;
  }

  protected toProfile(userinfo: unknown): SocialProfile {
    const info = userinfo as KakaoUserInfo;
    // 카카오 회원번호가 없으면 어떤 계정인지 알 수 없으므로 로그인시키지 않는다
    if (info.id === undefined || info.id === null) throw new Error('카카오 프로필에 id가 없습니다');
    const account = info.kakao_account ?? {};
    return {
      provider: this.provider,
      providerUserId: String(info.id),
      email: account.email?.toLowerCase() ?? null,
      // 유효하고 인증된 이메일만 확인된 이메일로 본다
      emailVerified: account.is_email_valid === true && account.is_email_verified === true,
      name: account.name ?? account.profile?.nickname ?? null,
    };
  }
}
