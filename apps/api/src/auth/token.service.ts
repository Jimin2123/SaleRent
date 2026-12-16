import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../redis/redis.service.js';
import { Tokens } from '../interfaces/jwt.interface.js';
import { refreshTtl } from '../configs/jwt.config.js';

// Redis에는 토큰 원문이 아니라 해시만 키로 둔다 (Redis가 유출돼도 토큰으로 쓸 수 없게)
function refreshKey(token: string) {
  return `refresh:${createHash('sha256').update(token).digest('hex')}`;
}

function loginCodeKey(code: string) {
  return `login-code:${createHash('sha256').update(code).digest('hex')}`;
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
    this.refreshTtl = refreshTtl(config);
  }

  // 액세스 토큰(JWT)과 리프레시 토큰(임의 문자열)을 발급한다
  async issueTokens(userId: string): Promise<Tokens> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.redis.set(refreshKey(refreshToken), userId, 'EX', this.refreshTtl);
    return { accessToken: await this.jwt.signAsync({ sub: userId }), refreshToken };
  }

  // 리프레시 토큰을 한 번 쓰고 없앤다. 유효하면 사용자 id, 아니면 null
  consume(refreshToken: string): Promise<string | null> {
    return this.redis.getdel(refreshKey(refreshToken));
  }

  // 소셜 로그인 콜백에서 웹으로 넘기는 1회용 코드. 60초 안에 토큰으로 바꿔야 한다
  async issueLoginCode(userId: string): Promise<string> {
    const code = randomBytes(32).toString('base64url');
    await this.redis.set(loginCodeKey(code), userId, 'EX', 60);
    return code;
  }

  // 로그인 코드를 한 번 쓰고 없앤다. 유효하면 사용자 id, 아니면 null
  consumeLoginCode(code: string): Promise<string | null> {
    return this.redis.getdel(loginCodeKey(code));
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
