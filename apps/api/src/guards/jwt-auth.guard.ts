import { Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';

import { TokenService } from '../auth/token.service.js';
import type { AuthRequest } from '../interfaces/auth.interface.js';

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
