import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import { CompanyGuard } from '../guards/company.guard.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { MemberItem } from '../interfaces/member.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateMemberDto } from './dto/update-member.dto.js';

// 회사의 직원. 정지·퇴사는 CompanyGuard가 매 요청 DB로 확인해서 바로 반영된다
@Injectable()
export class MembersService {
  private static readonly ITEM_SELECT = {
    id: true,
    role: true,
    status: true,
    joinedAt: true,
    leftAt: true,
    userId: true,
    user: { select: { name: true, email: true } },
  } satisfies Prisma.CompanyMemberSelect;

  constructor(private readonly prisma: PrismaService) {}

  // 대표·매니저·직원 순, 같은 역할은 먼저 합류한 순
  async list(companyId: string, status?: MemberItem['status']): Promise<MemberItem[]> {
    const members = await this.prisma.companyMember.findMany({
      where: { companyId, status: status ?? { not: 'LEFT' } },
      select: MembersService.ITEM_SELECT,
      orderBy: { joinedAt: 'asc' },
    });
    return members
      .map((member) => this.toItem(member))
      .sort((a, b) => CompanyGuard.RANK[b.role] - CompanyGuard.RANK[a.role]);
  }

  // 역할 변경·정지·정지 해제·퇴사. 자기 자신, 대표, 자기보다 높은 역할은 바꿀 수 없다
  async update(actor: AuthMember, id: string, dto: UpdateMemberDto): Promise<MemberItem> {
    const target = await this.prisma.companyMember.findFirst({
      where: { id, companyId: actor.companyId },
      select: { role: true, status: true },
    });
    if (!target) throw new NotFoundException('직원을 찾을 수 없습니다');
    if (id === actor.memberId) throw new ForbiddenException('자기 자신은 바꿀 수 없습니다');
    // 대표는 회사에 항상 한 명 남아야 하므로 역할·정지·퇴사를 바꾸지 않는다 (위임으로만)
    if (target.role === 'OWNER') throw new ForbiddenException('대표는 바꿀 수 없습니다');
    if (CompanyGuard.RANK[target.role] > CompanyGuard.RANK[actor.role]) {
      throw new ForbiddenException('자기보다 높은 역할의 직원은 바꿀 수 없습니다');
    }
    if (target.status === 'LEFT') throw new ConflictException('퇴사한 직원은 다시 초대하세요');

    const member = await this.prisma.companyMember.update({
      where: { id },
      data: {
        role: dto.role,
        status: dto.status,
        // 퇴사 상태와 퇴사 일시는 항상 함께 (ck_company_members_left)
        ...(dto.status && { leftAt: dto.status === 'LEFT' ? new Date() : null }),
      },
      select: MembersService.ITEM_SELECT,
    });
    return this.toItem(member);
  }

  private toItem(member: {
    id: string;
    role: MemberItem['role'];
    status: MemberItem['status'];
    joinedAt: Date;
    leftAt: Date | null;
    userId: string;
    user: { name: string; email: string | null };
  }): MemberItem {
    const { user, ...rest } = member;
    return { ...rest, name: user.name, email: user.email };
  }
}
