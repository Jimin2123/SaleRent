import type { ConfigService } from '@nestjs/config';

import type { AuthProvider } from '../../../generated/prisma/enums.js';
import type { SocialProfile, SocialProvider } from '../../../interfaces/social.interface.js';

// 제공자들이 같은 OAuth 2.0 인가 코드 흐름을 쓰고 다른 것은 주소·파라미터·프로필 모양뿐이라 여기서 공통으로 처리한다
// 환경변수는 {PREFIX}_CLIENT_ID, _CLIENT_SECRET, _CALLBACK_URL, _AUTHORIZE_URL, _TOKEN_URL, _USERINFO_URL
export abstract class OAuthProvider implements SocialProvider {
  // 제공자가 응답하지 않아도 콜백 요청이 끝없이 걸려 있지 않게 한다
  static readonly TIMEOUT_MS = 10_000;

  abstract readonly provider: AuthProvider;
  protected readonly clientId: string;
  protected readonly clientSecret: string;
  protected readonly redirectUri: string;
  private readonly authorizeEndpoint: string;
  private readonly tokenEndpoint: string;
  private readonly userinfoEndpoint: string;

  constructor(config: ConfigService, envPrefix: string) {
    this.clientId = config.getOrThrow<string>(`${envPrefix}_CLIENT_ID`);
    this.clientSecret = config.getOrThrow<string>(`${envPrefix}_CLIENT_SECRET`);
    this.redirectUri = config.getOrThrow<string>(`${envPrefix}_CALLBACK_URL`);
    this.authorizeEndpoint = config.getOrThrow<string>(`${envPrefix}_AUTHORIZE_URL`);
    this.tokenEndpoint = config.getOrThrow<string>(`${envPrefix}_TOKEN_URL`);
    this.userinfoEndpoint = config.getOrThrow<string>(`${envPrefix}_USERINFO_URL`);
  }

  // 로그인 화면 주소에 붙일 파라미터. 기본은 PKCE(S256)를 쓴다
  protected authorizeParams(state: string, codeChallenge: string): Record<string, string> {
    return {
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    };
  }

  // 토큰 요청 본문. 기본은 PKCE code_verifier를 보낸다
  protected tokenParams(code: string, codeVerifier: string, _state: string): Record<string, string> {
    return {
      grant_type: 'authorization_code',
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: this.redirectUri,
      code,
      code_verifier: codeVerifier,
    };
  }

  // 제공자의 사용자 정보 응답을 공통 프로필로 바꾼다. 사용자 ID가 없으면 예외를 던진다
  protected abstract toProfile(userinfo: unknown): SocialProfile;

  authorizeUrl(state: string, codeChallenge: string): string {
    return `${this.authorizeEndpoint}?${new URLSearchParams(this.authorizeParams(state, codeChallenge))}`;
  }

  async fetchProfile(code: string, codeVerifier: string, state: string): Promise<SocialProfile> {
    const tokenRes = await fetch(this.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: new URLSearchParams(this.tokenParams(code, codeVerifier, state)),
      signal: AbortSignal.timeout(OAuthProvider.TIMEOUT_MS),
    });
    if (!tokenRes.ok) throw new Error(`${this.provider} 토큰 교환 실패: ${tokenRes.status}`);
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) throw new Error(`${this.provider} 토큰 응답에 access_token이 없습니다`);

    const infoRes = await fetch(this.userinfoEndpoint, {
      headers: { Authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(OAuthProvider.TIMEOUT_MS),
    });
    if (!infoRes.ok) throw new Error(`${this.provider} 프로필 조회 실패: ${infoRes.status}`);
    return this.toProfile(await infoRes.json());
  }
}
