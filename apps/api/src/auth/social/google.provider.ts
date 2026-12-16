import { ConfigService } from '@nestjs/config';

import type { GoogleUserInfo, SocialProfile, SocialProvider } from '../../interfaces/social.interface.js';

export class GoogleProvider implements SocialProvider {
  // 구글이 응답하지 않아도 콜백 요청이 끝없이 걸려 있지 않게 한다
  static readonly TIMEOUT_MS = 10_000;

  readonly provider = 'GOOGLE' as const;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly authorizeEndpoint: string;
  private readonly tokenEndpoint: string;
  private readonly userinfoEndpoint: string;
  private readonly redirectUri: string;

  constructor(config: ConfigService) {
    this.clientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
    this.clientSecret = config.getOrThrow<string>('GOOGLE_CLIENT_SECRET');
    this.redirectUri = config.getOrThrow<string>('GOOGLE_CALLBACK_URL');
    this.authorizeEndpoint = config.getOrThrow<string>('GOOGLE_AUTHORIZE_URL');
    this.tokenEndpoint = config.getOrThrow<string>('GOOGLE_TOKEN_URL');
    this.userinfoEndpoint = config.getOrThrow<string>('GOOGLE_USERINFO_URL');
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
    return `${this.authorizeEndpoint}?${params}`;
  }

  async fetchProfile(code: string, codeVerifier: string): Promise<SocialProfile> {
    const tokenRes = await fetch(this.tokenEndpoint, {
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
      signal: AbortSignal.timeout(GoogleProvider.TIMEOUT_MS),
    });
    if (!tokenRes.ok) throw new Error(`구글 토큰 교환 실패: ${tokenRes.status}`);
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const infoRes = await fetch(this.userinfoEndpoint, {
      headers: { Authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(GoogleProvider.TIMEOUT_MS),
    });
    if (!infoRes.ok) throw new Error(`구글 프로필 조회 실패: ${infoRes.status}`);
    const info = (await infoRes.json()) as GoogleUserInfo;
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
