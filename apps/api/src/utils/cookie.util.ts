import { CookieOptions, Response, Request } from 'express';
import { AccessTokenResult, Tokens } from '../interfaces/jwt.interface.js';

const REFRESH_TOKEN = 'refresh_token';

/**
 * 인증정보 쿠키
 */
export function setAuthCookies(res: Response, tokens: Tokens, option: CookieOptions): AccessTokenResult {
  res.cookie(REFRESH_TOKEN, tokens.refreshToken, option);
  return { accessToken: tokens.accessToken };
}

export function clearAuthCookies(res: Response, option: CookieOptions): void {
  const { maxAge: _maxAge, ...clearOptions } = option;
  res.clearCookie(REFRESH_TOKEN, clearOptions);
}

export function readRefreshToken(req: Request): string | undefined {
  const value: unknown = req.cookies?.[REFRESH_TOKEN];
  return typeof value === 'string' && value ? value : undefined;
}
