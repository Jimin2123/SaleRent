import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { refreshTtl } from '../configs/jwt.config.js';
import type { Tokens } from '../interfaces/jwt.interface.js';
import { RedisService } from '../redis/redis.service.js';
import { hashedKey, randomToken } from '../utils/token.util.js';

@Injectable()
export class TokenService {
  // 소셜 로그인 코드 유효 시간(초). 웹이 리다이렉트 직후 바로 교환한다
  static readonly LOGIN_CODE_TTL = 60;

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
    const refreshToken = randomToken();
    await this.redis.set(hashedKey('refresh', refreshToken), userId, 'EX', this.refreshTtl);
    return { accessToken: await this.jwt.signAsync({ sub: userId }), refreshToken };
  }

  // 리프레시 토큰을 한 번 쓰고 없앤다. 유효하면 사용자 id, 아니면 null
  consume(refreshToken: string): Promise<string | null> {
    return this.redis.getdel(hashedKey('refresh', refreshToken));
  }

  // 소셜 로그인 콜백에서 웹으로 넘기는 1회용 코드. LOGIN_CODE_TTL 안에 토큰으로 바꿔야 한다
  async issueLoginCode(userId: string): Promise<string> {
    const code = randomToken();
    await this.redis.set(hashedKey('login-code', code), userId, 'EX', TokenService.LOGIN_CODE_TTL);
    return code;
  }

  // 로그인 코드를 한 번 쓰고 없앤다. 유효하면 사용자 id, 아니면 null
  consumeLoginCode(code: string): Promise<string | null> {
    return this.redis.getdel(hashedKey('login-code', code));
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
