import { ConfigService } from '@nestjs/config';
import type { JwtModuleOptions } from '@nestjs/jwt';

import { parseDuration } from '../utils/env.util.js';

export const jwtConfig = (config: ConfigService): JwtModuleOptions => {
  const issuer = config.getOrThrow<string>('TOKEN_ISSUER');
  const audience = config.getOrThrow<string>('TOKEN_AUDIENCE');
  return {
    secret: config.getOrThrow<string>('JWT_ACCESS_TOKEN_SECRET_KEY'),
    signOptions: {
      expiresIn: parseDuration(config.getOrThrow<string>('JWT_ACCESS_TOKEN_EXPIRATION_TIME')),
      issuer,
      audience,
    },
    verifyOptions: { issuer, audience },
  };
};

// 리프레시 토큰 유효 기간(초). Redis 만료와 쿠키 Max-Age에 쓴다
export const refreshTtl = (config: ConfigService): number =>
  parseDuration(config.getOrThrow<string>('JWT_REFRESH_TOKEN_EXPIRATION_TIME'));
