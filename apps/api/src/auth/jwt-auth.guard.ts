import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AUTH_ERROR } from './auth.constants.js';
import type { AuthUser } from './auth.types.js';
import { TokenService } from './token.service.js';

// Authorization: Bearer <accessToken> 검사. 통과하면 request.user에 AuthUser를 넣는다
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw unauthorized();

    try {
      const payload = await this.tokens.verifyAccessToken(token);
      req.user = { userId: payload.sub, companyId: payload.cid ?? null, role: payload.role ?? null };
      return true;
    } catch {
      throw unauthorized();
    }
  }
}

function unauthorized() {
  return new UnauthorizedException({
    statusCode: 401,
    code: 'INVALID_ACCESS_TOKEN',
    message: AUTH_ERROR.INVALID_ACCESS_TOKEN,
  });
}
