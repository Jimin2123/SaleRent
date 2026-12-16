import type { ConfigService } from '@nestjs/config';

import type { GoogleUserInfo, SocialProfile } from '../../../interfaces/social.interface.js';
import { OAuthProvider } from './oauth.provider.js';

// 주소 기본값은 https://accounts.google.com/.well-known/openid-configuration 기준
export class GoogleProvider extends OAuthProvider {
  readonly provider = 'GOOGLE' as const;

  constructor(config: ConfigService) {
    super(config, 'GOOGLE');
  }

  protected authorizeParams(state: string, codeChallenge: string): Record<string, string> {
    return { ...super.authorizeParams(state, codeChallenge), scope: 'openid email profile' };
  }

  protected toProfile(userinfo: unknown): SocialProfile {
    const info = userinfo as GoogleUserInfo;
    // sub가 없으면 어떤 계정인지 알 수 없으므로 로그인시키지 않는다
    if (!info.sub) throw new Error('구글 프로필에 sub가 없습니다');
    return {
      provider: this.provider,
      providerUserId: info.sub,
      email: info.email?.toLowerCase() ?? null,
      emailVerified: info.email_verified === true,
      name: info.name ?? null,
    };
  }
}
