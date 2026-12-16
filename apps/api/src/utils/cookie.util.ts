import { CookieOptions, Response, Request } from 'express';
import { AccessTokenResult, Tokens } from '../interfaces/jwt.interface.js';

const REFRESH_TOKEN = 'refresh_token';
const OAUTH_STATE = 'oauth_state';

/**
 * 리프레시 토큰 쿠키 옵션
 */
export function refreshCookieOptions(isProduction: boolean, ttlSeconds: number): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    // 다른 사이트에서 시작한 요청에는 쿠키를 보내지 않는다 (CSRF 방지)
    sameSite: 'strict',
    // 인증 API에만 쿠키를 보낸다
    path: '/api/v1/auth',
    maxAge: ttlSeconds * 1000,
  };
}

/**
 * 소셜 로그인 state 쿠키 옵션
 */
export function stateCookieOptions(isProduction: boolean, ttlSeconds: number): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    // 제공자에서 돌아오는 요청은 다른 사이트에서 시작한 이동이라 Strict면 쿠키가 오지 않는다
    sameSite: 'lax',
    path: '/api/v1/auth/social',
    maxAge: ttlSeconds * 1000,
  };
}

/**
 * 인증정보 쿠키
 */
export function setAuthCookies(res: Response, tokens: Tokens, option: CookieOptions): AccessTokenResult {
  res.cookie(REFRESH_TOKEN, tokens.refreshToken, option);
  return { accessToken: tokens.accessToken };
}

export function clearAuthCookies(res: Response, option: CookieOptions): void {
  clearCookie(res, REFRESH_TOKEN, option);
}

export function readRefreshToken(req: Request): string | undefined {
  return readCookie(req, REFRESH_TOKEN);
}

/**
 * 소셜 로그인 state 쿠키 (로그인을 시작한 브라우저와 콜백을 묶는다)
 */
export function setStateCookie(res: Response, state: string, option: CookieOptions): void {
  res.cookie(OAUTH_STATE, state, option);
}

export function clearStateCookie(res: Response, option: CookieOptions): void {
  clearCookie(res, OAUTH_STATE, option);
}

export function readStateCookie(req: Request): string | undefined {
  return readCookie(req, OAUTH_STATE);
}

// 지울 때 maxAge가 있으면 express가 만료 시각을 덮어쓰므로 뺀다
function clearCookie(res: Response, name: string, option: CookieOptions): void {
  const { maxAge: _maxAge, ...clearOptions } = option;
  res.clearCookie(name, clearOptions);
}

function readCookie(req: Request, name: string): string | undefined {
  const value: unknown = req.cookies?.[name];
  return typeof value === 'string' && value ? value : undefined;
}
