import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { TokenService } from '../auth/token.service.js';

export interface AuthUser {
  id: string;
}

export type AuthRequest = Request & { user: AuthUser };

// Authorization: Bearer <액세스 토큰>을 확인하고 req.user에 사용자 id를 넣는다
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const [type, token] = req.headers.authorization?.split(' ') ?? [];
    const userId = type === 'Bearer' && token ? await this.tokens.verifyAccess(token) : null;
    if (!userId) throw new UnauthorizedException();
    req.user = { id: userId };
    return true;
  }
}
