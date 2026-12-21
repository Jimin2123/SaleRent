import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';

import type { Prisma } from '../generated/prisma/client.js';
import type { MemberRole } from '../generated/prisma/enums.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { AcceptedInvitation, InvitationItem, InvitationPreview } from '../interfaces/invitation.interface.js';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../utils/prisma.util.js';
import { randomToken, sha256Hex } from '../utils/token.util.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { InvitationSignupDto } from './dto/invitation-signup.dto.js';

// 직원 초대. 링크의 토큰은 메일로만 보내고 DB에는 해시만 둔다
@Injectable()
export class InvitationsService {
  // 초대 링크를 쓸 수 있는 기간 (7일)
  static readonly TTL_MS = 7 * 24 * 60 * 60 * 1000;

  private static readonly ROLE_LABEL: Record<MemberRole, string> = { OWNER: '대표', MANAGER: '매니저', STAFF: '직원' };

  // 목록·메일에 필요한 값
  private static readonly ITEM_SELECT = {
    id: true,
    inviteeEmail: true,
    role: true,
    status: true,
    expiresAt: true,
    createdAt: true,
    invitedBy: { select: { user: { select: { name: true } } } },
    company: { select: { name: true } },
  } satisfies Prisma.CompanyInvitationSelect;

  private readonly logger = new Logger(InvitationsService.name);
  private readonly webUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.webUrl = config.getOrThrow<string>('WEB_URL');
  }

  // 초대를 만들고 메일을 보낸다. 메일을 못 보내면 초대도 남기지 않는다
  async create(member: AuthMember, dto: CreateInvitationDto): Promise<InvitationItem> {
    const { companyId } = member;
    const joined = await this.prisma.companyMember.findFirst({
      where: {
        companyId,
        status: { not: 'LEFT' },
        user: { email: { equals: dto.email, mode: 'insensitive' }, status: { not: 'WITHDRAWN' } },
      },
      select: { id: true },
    });
    if (joined) throw new ConflictException('이미 소속된 직원입니다');

    // 기간이 지난 대기 초대는 저절로 EXPIRED가 되지 않아 uk_company_invitations_pending에 걸리므로 먼저 바꾼다
    await this.prisma.companyInvitation.updateMany({
      where: { companyId, inviteeEmail: dto.email, status: 'PENDING', expiresAt: { lte: new Date() } },
      data: { status: 'EXPIRED' },
    });

    const token = randomToken();
    const invitation = await this.withPendingConflict(() =>
      this.prisma.companyInvitation.create({
        data: {
          companyId,
          inviteeEmail: dto.email,
          role: dto.role,
          tokenHash: sha256Hex(token),
          expiresAt: this.newExpiresAt(),
          invitedById: member.memberId,
        },
        select: InvitationsService.ITEM_SELECT,
      }),
    );

    try {
      await this.sendMail(invitation, token);
    } catch (e) {
      await this.prisma.companyInvitation.delete({ where: { id: invitation.id } });
      throw e;
    }
    return this.toItem(invitation);
  }

  // 대기 중이거나 기간이 지난 초대 (최근 것부터). 수락·취소된 것은 뺀다
  async list(companyId: string): Promise<InvitationItem[]> {
    const invitations = await this.prisma.companyInvitation.findMany({
      where: { companyId, status: { in: ['PENDING', 'EXPIRED'] } },
      select: InvitationsService.ITEM_SELECT,
      orderBy: { createdAt: 'desc' },
    });
    return invitations.map((invitation) => this.toItem(invitation));
  }

  // 새 링크로 다시 보낸다. 기존 링크는 더 쓸 수 없고 기간은 다시 7일
  async resend(companyId: string, id: string): Promise<InvitationItem> {
    const current = await this.prisma.companyInvitation.findFirst({
      where: { id, companyId, status: { in: ['PENDING', 'EXPIRED'] } },
      select: { id: true },
    });
    if (!current) throw new NotFoundException('초대를 찾을 수 없습니다');

    const token = randomToken();
    // 기간이 지난 초대를 되살릴 때 같은 이메일로 다른 대기 초대가 있으면 409
    const invitation = await this.withPendingConflict(() =>
      this.prisma.companyInvitation.update({
        where: { id },
        data: { status: 'PENDING', tokenHash: sha256Hex(token), expiresAt: this.newExpiresAt() },
        select: InvitationsService.ITEM_SELECT,
      }),
    );
    await this.sendMail(invitation, token);
    return this.toItem(invitation);
  }

  async cancel(companyId: string, id: string): Promise<void> {
    const { count } = await this.prisma.companyInvitation.updateMany({
      where: { id, companyId, status: { in: ['PENDING', 'EXPIRED'] } },
      data: { status: 'CANCELED' },
    });
    if (count === 0) throw new NotFoundException('초대를 찾을 수 없습니다');
  }

  // 링크로 들어온 사람에게 보여 줄 초대 내용
  async preview(token: string): Promise<InvitationPreview> {
    const invitation = await this.findUsable(token);
    const account = await this.prisma.user.findFirst({
      where: { email: { equals: invitation.inviteeEmail, mode: 'insensitive' }, status: { not: 'WITHDRAWN' } },
      select: { id: true },
    });
    return {
      companyName: invitation.company.name,
      role: invitation.role,
      inviteeEmail: invitation.inviteeEmail,
      expiresAt: invitation.expiresAt,
      hasAccount: account !== null,
    };
  }

  // 로그인한 기존 계정으로 수락. 초대받은 이메일의 계정만 수락할 수 있다
  async accept(userId: string, token: string): Promise<AcceptedInvitation> {
    const invitation = await this.findUsable(token);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (user?.email?.toLowerCase() !== invitation.inviteeEmail) {
      throw new ForbiddenException('초대받은 이메일로 로그인한 계정만 수락할 수 있습니다');
    }

    await this.withMemberConflict(() =>
      this.prisma.$transaction(async (tx) => {
        await this.claim(tx, invitation.id, userId);
        await this.join(tx, invitation, userId);
      }),
    );
    return { company: { id: invitation.companyId, name: invitation.company.name }, role: invitation.role };
  }

  // 초대받은 이메일로 새 계정을 만들고 합류시킨 뒤 사용자 id를 돌려준다
  async signup(dto: InvitationSignupDto): Promise<string> {
    const invitation = await this.findUsable(dto.token);
    const passwordHash = await argon2.hash(dto.password);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: dto.name,
            email: invitation.inviteeEmail,
            phone: dto.phone,
            accounts: { create: { provider: 'LOCAL', providerUserId: invitation.inviteeEmail, passwordHash } },
          },
        });
        await this.claim(tx, invitation.id, user.id);
        await this.join(tx, invitation, user.id);
        return user.id;
      });
    } catch (e) {
      if (isUniqueViolation(e, 'uk_users_active_email') || isUniqueViolation(e, 'uk_accounts_provider_user')) {
        throw new ConflictException('이미 가입한 이메일입니다. 로그인한 뒤 초대를 수락하세요');
      }
      throw e;
    }
  }

  // 대기 중이고 기간이 남은, 운영 중인 회사의 초대. 아니면 모두 같은 404
  private async findUsable(token: string) {
    const invitation = await this.prisma.companyInvitation.findFirst({
      where: {
        tokenHash: sha256Hex(token),
        status: 'PENDING',
        expiresAt: { gt: new Date() },
        company: { status: 'ACTIVE' },
      },
      select: { id: true, companyId: true, inviteeEmail: true, role: true, expiresAt: true, company: true },
    });
    if (!invitation) throw new NotFoundException('만료되었거나 사용할 수 없는 초대입니다');
    return invitation;
  }

  // 초대를 수락 처리한다. 그사이 다른 요청이 먼저 썼거나 취소됐으면 404
  private async claim(tx: Prisma.TransactionClient, id: string, userId: string): Promise<void> {
    const { count } = await tx.companyInvitation.updateMany({
      where: { id, status: 'PENDING', expiresAt: { gt: new Date() } },
      data: { status: 'ACCEPTED', acceptedAt: new Date(), acceptedByUserId: userId },
    });
    if (count === 0) throw new NotFoundException('만료되었거나 사용할 수 없는 초대입니다');
  }

  // 회사에 합류시킨다. 퇴사했던 회사면 기존 소속을 되살린다 (회사·사용자당 한 줄)
  private async join(
    tx: Prisma.TransactionClient,
    invitation: { companyId: string; role: MemberRole },
    userId: string,
  ): Promise<void> {
    const { companyId, role } = invitation;
    const existing = await tx.companyMember.findUnique({
      where: { companyId_userId: { companyId, userId } },
      select: { id: true, status: true },
    });
    if (!existing) {
      await tx.companyMember.create({ data: { companyId, userId, role } });
      return;
    }
    if (existing.status !== 'LEFT') throw new ConflictException('이미 소속된 회사입니다');
    await tx.companyMember.update({
      where: { id: existing.id },
      data: { role, status: 'ACTIVE', leftAt: null, joinedAt: new Date() },
    });
  }

  private async sendMail(
    invitation: { inviteeEmail: string; role: MemberRole; expiresAt: Date; company: { name: string } },
    token: string,
  ): Promise<void> {
    const companyName = invitation.company.name;
    // 토큰은 #뒤에 넣어 웹 서버 로그나 Referer로 새지 않게 한다
    const link = `${this.webUrl}/invite#token=${token}`;
    const until = invitation.expiresAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
    try {
      await this.mail.send({
        to: invitation.inviteeEmail,
        subject: `[SaleRent] ${companyName}에서 초대했습니다`,
        text: [
          `${companyName}에서 ${InvitationsService.ROLE_LABEL[invitation.role]}(으)로 초대했습니다.`,
          '',
          `아래 링크에서 가입하거나 수락하세요. 링크는 ${until}까지 쓸 수 있습니다.`,
          link,
        ].join('\n'),
      });
    } catch (e) {
      this.logger.error(`초대 메일 발송 실패: ${(e as Error).message}`);
      throw new ServiceUnavailableException('초대 메일을 보내지 못했습니다. 잠시 후 다시 시도하세요');
    }
  }

  private newExpiresAt(): Date {
    return new Date(Date.now() + InvitationsService.TTL_MS);
  }

  // 같은 이메일로 대기 중인 초대가 이미 있으면 409
  private async withPendingConflict<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (e) {
      if (isUniqueViolation(e, 'uk_company_invitations_pending')) {
        throw new ConflictException('이미 초대한 이메일입니다');
      }
      throw e;
    }
  }

  // 같은 사람이 동시에 두 번 수락하면 하나는 uk_company_members_company_user에 걸린다
  private async withMemberConflict<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (e) {
      if (isUniqueViolation(e, 'uk_company_members_company_user')) {
        throw new ConflictException('이미 소속된 회사입니다');
      }
      throw e;
    }
  }

  private toItem(invitation: {
    id: string;
    inviteeEmail: string;
    role: MemberRole;
    status: InvitationItem['status'];
    expiresAt: Date;
    createdAt: Date;
    invitedBy: { user: { name: string } };
  }): InvitationItem {
    const expired = invitation.status === 'PENDING' && invitation.expiresAt <= new Date();
    return {
      id: invitation.id,
      inviteeEmail: invitation.inviteeEmail,
      role: invitation.role,
      status: expired ? 'EXPIRED' : invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      invitedBy: { name: invitation.invitedBy.user.name },
    };
  }
}
