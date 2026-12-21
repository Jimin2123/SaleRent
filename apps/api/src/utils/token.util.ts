import { createHash, randomBytes } from 'node:crypto';

// 리프레시 토큰, 로그인 코드, state 등에 쓰는 추측할 수 없는 임의 문자열
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

// Redis 키. 원문이 아니라 해시를 써서 Redis가 유출돼도 값을 토큰으로 쓸 수 없게 한다
export function hashedKey(prefix: string, token: string): string {
  return `${prefix}:${createHash('sha256').update(token).digest('hex')}`;
}

// PKCE(S256) code_challenge: code_verifier의 SHA-256을 base64url로
export function pkceChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier).digest('base64url');
}

// DB에 저장하는 토큰 해시 (SHA-256 hex 64자). 원문은 저장하지 않는다
export function sha256Hex(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
