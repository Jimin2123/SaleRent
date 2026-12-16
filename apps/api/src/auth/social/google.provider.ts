import { ConfigService } from '@nestjs/config';
import { SocialProfile, SocialProvider } from './social-provider.interface.js';

// 주소는 https://accounts.google.com/.well-known/openid-configuration 기준
const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

interface GoogleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

export class GoogleProvider implements SocialProvider {
  readonly provider = 'GOOGLE' as const;
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(
    config: ConfigService,
    private readonly redirectUri: string,
  ) {
    this.clientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
    this.clientSecret = config.getOrThrow<string>('GOOGLE_CLIENT_SECRET');
  }

  authorizeUrl(state: string, codeChallenge: string): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `${AUTHORIZE_URL}?${params}`;
  }

  async fetchProfile(code: string, codeVerifier: string): Promise<SocialProfile> {
    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`구글 토큰 교환 실패: ${tokenRes.status}`);
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const infoRes = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${access_token}` } });
    if (!infoRes.ok) throw new Error(`구글 프로필 조회 실패: ${infoRes.status}`);
    const info = (await infoRes.json()) as GoogleUserInfo;

    return {
      provider: this.provider,
      providerUserId: info.sub,
      email: info.email?.toLowerCase() ?? null,
      emailVerified: info.email_verified === true,
      name: info.name ?? null,
    };
  }
}
