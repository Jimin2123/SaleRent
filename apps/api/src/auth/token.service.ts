import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../redis/redis.service.js';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

// "30s", "15m", "12h", "7d" → 초
export function parseDuration(value: string): number {
  const m = /^(\d+)([smhd])$/.exec(value.trim());
  if (!m) throw new Error(`기간 형식이 아닙니다: ${value}`);
  return Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's' | 'm' | 'h' | 'd'];
}

// Redis에는 토큰 원문이 아니라 해시만 키로 둔다 (Redis가 유출돼도 토큰으로 쓸 수 없게)
function refreshKey(token: string) {
  return `refresh:${createHash('sha256').update(token).digest('hex')}`;
}

@Injectable()
export class TokenService {
  // 리프레시 토큰 유효 기간(초). 쿠키 Max-Age에도 쓴다
  readonly refreshTtl: number;

  constructor(
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    config: ConfigService,
  ) {
    this.refreshTtl = parseDuration(config.getOrThrow<string>('JWT_REFRESH_TOKEN_EXPIRATION_TIME'));
  }

  // 액세스 토큰(JWT)과 리프레시 토큰(임의 문자열)을 발급한다
  async issue(userId: string): Promise<TokenPair> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.redis.set(refreshKey(refreshToken), userId, 'EX', this.refreshTtl);
    return { accessToken: await this.jwt.signAsync({ sub: userId }), refreshToken };
  }

  // 리프레시 토큰을 한 번 쓰고 없앤다. 유효하면 사용자 id, 아니면 null
  consume(refreshToken: string): Promise<string | null> {
    return this.redis.getdel(refreshKey(refreshToken));
  }

  // 액세스 토큰을 검증한다. 유효하면 사용자 id, 아니면 null
  async verifyAccess(accessToken: string): Promise<string | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(accessToken);
      return payload.sub;
    } catch {
      return null;
    }
  }
}
