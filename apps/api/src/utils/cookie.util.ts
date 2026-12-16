import type { CookieOptions, Request, Response } from 'express';

import type { AccessTokenResult, Tokens } from '../interfaces/jwt.interface.js';

// 쿠키마다 다른 것은 이름, SameSite, Path뿐이다. httpOnly·Secure·만료 처리는 모두 같다
function defineCookie(name: string, sameSite: 'strict' | 'lax', path: string) {
  return {
    options(isProduction: boolean, ttlSeconds: number): CookieOptions {
      return { httpOnly: true, secure: isProduction, sameSite, path, maxAge: ttlSeconds * 1000 };
    },
    set(res: Response, value: string, option: CookieOptions): void {
      res.cookie(name, value, option);
    },
    read(req: Request): string | undefined {
      const value: unknown = req.cookies?.[name];
      return typeof value === 'string' && value ? value : undefined;
    },
    // 지울 때 maxAge가 있으면 express가 만료 시각을 덮어쓰므로 뺀다
    clear(res: Response, option: CookieOptions): void {
      const { maxAge: _maxAge, ...clearOptions } = option;
      res.clearCookie(name, clearOptions);
    },
  };
}

// 다른 사이트에서 시작한 요청에는 보내지 않고(CSRF 방지), 인증 API에만 보낸다
export const refreshTokenCookie = defineCookie('refresh_token', 'strict', '/api/v1/auth');

// 로그인을 시작한 브라우저와 콜백을 묶는다
// 제공자에서 돌아오는 요청은 다른 사이트에서 시작한 이동이라 Strict면 쿠키가 오지 않아 Lax로 둔다
export const oauthStateCookie = defineCookie('oauth_state', 'lax', '/api/v1/auth/social');

// 리프레시 토큰은 쿠키로 심고, 액세스 토큰은 본문으로 돌려준다
export function setAuthCookies(res: Response, tokens: Tokens, option: CookieOptions): AccessTokenResult {
  refreshTokenCookie.set(res, tokens.refreshToken, option);
  return { accessToken: tokens.accessToken };
}
