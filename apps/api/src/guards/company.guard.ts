import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';

import { Roles } from '../decorators/roles.decorator.js';
import type { MemberRole } from '../generated/prisma/enums.js';
import type { CompanyRequest } from '../interfaces/auth.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';

// X-Company-Id 헤더의 회사에 로그인 사용자가 ACTIVE 멤버로 속해 있는지 확인하고 req.member에 넣는다
// 역할·정지가 바로 반영되도록 토큰에 담지 않고 매 요청 DB로 확인한다. 전역 JwtAuthGuard 뒤에 돈다
@Injectable()
export class CompanyGuard implements CanActivate {
  // 클수록 높은 역할
  private static readonly RANK: Record<MemberRole, number> = { OWNER: 3, MANAGER: 2, STAFF: 1 };

  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<CompanyRequest>();
    const companyId = req.headers['x-company-id'];
    if (typeof companyId !== 'string' || !isUUID(companyId)) {
      throw new BadRequestException('X-Company-Id 헤더에 회사 id가 필요합니다');
    }

    // 없는 회사와 남의 회사를 같은 403으로 답해 다른 회사가 있는지 알 수 없게 한다
    const member = await this.prisma.companyMember.findFirst({
      where: {
        companyId,
        userId: req.user.id,
        status: 'ACTIVE',
        company: { status: 'ACTIVE' },
        user: { status: 'ACTIVE' },
      },
      select: { id: true, role: true },
    });
    if (!member) throw new ForbiddenException('이 회사에 접근할 수 없습니다');

    const minRole = this.reflector.getAllAndOverride(Roles, [context.getHandler(), context.getClass()]);
    if (minRole && CompanyGuard.RANK[member.role] < CompanyGuard.RANK[minRole]) {
      throw new ForbiddenException('권한이 없습니다');
    }

    req.member = { companyId, memberId: member.id, role: member.role };
    return true;
  }
}
