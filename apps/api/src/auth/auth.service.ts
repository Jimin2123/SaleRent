import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';

import type { LoginMethod, MeResult, OwnerInput } from '../interfaces/auth.interface.js';
import type { Tokens } from '../interfaces/jwt.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../utils/prisma.util.js';
import { BusinessStatusService } from './business-status.service.js';
import { LoginDto } from './dto/login.dto.js';
import { SignupDto } from './dto/signup.dto.js';
import { TokenService } from './token.service.js';

@Injectable()
export class AuthService {
  // 이메일이 없을 때도 비밀번호 검증과 비슷한 시간이 걸리게 하는 더미 해시
  private readonly dummyHash = argon2.hash('dummy-password-for-timing');

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly businessStatus: BusinessStatusService,
  ) {}

  // 대표 가입 후 바로 로그인시킨다. 토큰은 가입이 커밋된 뒤에 발급한다
  async signup(dto: SignupDto): Promise<Tokens> {
    // 소셜 계정의 제공자 ID는 이메일이 아니라 계정 중복으로는 걸리지 않으므로 사용자 이메일을 따로 본다
    if (await this.isEmailTaken(dto.email)) throw new ConflictException('이미 가입한 이메일입니다');
    const passwordHash = await argon2.hash(dto.password);
    const userId = await this.createOwner(
      {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        account: { provider: 'LOCAL', providerUserId: dto.email, passwordHash },
        company: dto.company,
      },
      '이미 가입한 이메일입니다',
    );
    return this.tokens.issueTokens(userId);
  }

  // 사용자·계정·회사·OWNER 멤버를 한 트랜잭션에서 만들고 사용자 id를 돌려준다
  // 같은 계정(제공자, 제공자 ID)이 이미 있으면 conflictMessage로 409
  // 같은 이메일의 사용자가 그사이 가입했으면(uk_users_active_email) 이메일 중복 409
  // 계속사업자가 아니면 회사를 만들지 않는다 (BusinessStatusService)
  async createOwner(input: OwnerInput, conflictMessage: string): Promise<string> {
    await this.businessStatus.assertActive(input.company.businessRegistrationNo);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            phone: input.phone,
            accounts: { create: input.account },
          },
        });
        await tx.company.create({
          data: {
            ...input.company,
            companyMembers: { create: { userId: user.id, role: 'OWNER' } },
          },
        });
        return user.id;
      });
    } catch (e) {
      if (isUniqueViolation(e, 'uk_accounts_provider_user')) {
        throw new ConflictException(conflictMessage);
      }
      if (isUniqueViolation(e, 'uk_users_active_email')) {
        throw new ConflictException('이미 가입한 이메일입니다');
      }
      throw e;
    }
  }

  // 이메일·비밀번호 로그인. 실패 이유(이메일 없음/비밀번호 틀림)는 구분해 알려 주지 않는다
  async login(dto: LoginDto): Promise<Tokens> {
    const account = await this.prisma.account.findUnique({
      where: { provider_providerUserId: { provider: 'LOCAL', providerUserId: dto.email } },
      include: { user: true },
    });

    // 계정이 없거나 비밀번호가 없어도 항상 verify를 수행해 응답 시간을 맞춘다
    const hash = account?.passwordHash ?? (await this.dummyHash);
    const passwordOk = await argon2.verify(hash, dto.password);

    // passwordHash 없는 계정은 verify 결과와 무관하게 거부한다
    if (!account?.passwordHash || !passwordOk) {
      throw new UnauthorizedException('이메일 또는 비밀번호가 올바르지 않습니다');
    }

    await this.assertCanSignIn(account.userId);
    await this.prisma.account.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
    return this.tokens.issueTokens(account.userId);
  }

  // 리프레시 토큰을 새 토큰 쌍으로 바꾼다 (쓴 토큰은 다시 못 씀)
  async refresh(refreshToken: string): Promise<Tokens> {
    const userId = await this.tokens.consume(refreshToken);
    if (!userId) throw new UnauthorizedException('유효하지 않은 리프레시 토큰입니다');
    await this.assertCanSignIn(userId);
    return this.tokens.issueTokens(userId);
  }

  // 소셜 로그인 코드를 토큰으로 바꾼다 (쓴 코드는 다시 못 씀)
  async exchangeLoginCode(code: string): Promise<Tokens> {
    const userId = await this.tokens.consumeLoginCode(code);
    if (!userId) throw new UnauthorizedException('유효하지 않은 로그인 코드입니다');
    await this.assertCanSignIn(userId);
    return this.tokens.issueTokens(userId);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.consume(refreshToken);
  }

  async me(userId: string): Promise<MeResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: { where: { status: 'ACTIVE' }, include: { company: true }, orderBy: { joinedAt: 'asc' } },
      },
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException();
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      memberships: user.memberships.map((m) => ({
        company: { id: m.company.id, name: m.company.name },
        role: m.role,
      })),
    };
  }

  // 연결된 로그인 수단 목록 (먼저 연결한 순)
  loginMethods(userId: string): Promise<LoginMethod[]> {
    return this.prisma.account.findMany({
      where: { userId },
      select: { provider: true, linkedAt: true, lastLoginAt: true },
      orderBy: { linkedAt: 'asc' },
    });
  }

  // 탈퇴하지 않은 사용자 중 같은 이메일이 있는지 (대소문자 무시). 로컬·소셜 가입이 함께 쓴다
  async isEmailTaken(email: string): Promise<boolean> {
    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, status: { not: 'WITHDRAWN' } },
      select: { id: true },
    });
    return existing !== null;
  }

  // 사용자가 활성 상태이고 활성 소속이 하나 이상 있어야 로그인·재발급할 수 있다
  async assertCanSignIn(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, _count: { select: { memberships: { where: { status: 'ACTIVE' } } } } },
    });
    if (!user || user.status !== 'ACTIVE' || user._count.memberships === 0) {
      throw new ForbiddenException('사용할 수 없는 계정입니다');
    }
  }
}
