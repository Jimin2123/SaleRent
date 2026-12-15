import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { TokenService } from './token.service.js';
import { Tokens } from '../interfaces/jwt.interface.js';

// 지정한 유니크 제약 위반인지 확인한다 (driver adapter가 위반한 제약 이름을 meta에 담는다)
function isUniqueViolation(e: unknown, constraint: string): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
  const adapterError = e.meta?.driverAdapterError as { cause?: { constraint?: { index?: string } } } | undefined;
  return adapterError?.cause?.constraint?.index === constraint;
}

export interface SignupResult {
  user: { id: string; name: string; email: string };
  company: { id: string; name: string };
  role: 'OWNER';
}

export interface MeResult {
  id: string;
  name: string;
  email: string | null;
  memberships: { company: { id: string; name: string }; role: string }[];
}

// 이메일이 없을 때도 비밀번호 검증과 비슷한 시간이 걸리게 하는 더미 해시
const dummyHash = argon2.hash('dummy-password-for-timing');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  // 대표 가입: 사용자·LOCAL 계정·회사·OWNER 멤버를 한 트랜잭션에서 만든다
  async signup(dto: SignupDto): Promise<SignupResult> {
    const passwordHash = await argon2.hash(dto.password);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: dto.name,
            email: dto.email,
            phone: dto.phone,
            accounts: { create: { provider: 'LOCAL', providerUserId: dto.email, passwordHash } },
          },
        });
        const company = await tx.company.create({
          data: {
            ...dto.company,
            companyMembers: { create: { userId: user.id, role: 'OWNER' } },
          },
        });
        return {
          user: { id: user.id, name: user.name, email: dto.email },
          company: { id: company.id, name: company.name },
          role: 'OWNER' as const,
        };
      });
    } catch (e) {
      if (isUniqueViolation(e, 'uk_accounts_provider_user')) {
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

    if (!account) {
      await argon2.verify(await dummyHash, dto.password);
      throw new UnauthorizedException('이메일 또는 비밀번호가 올바르지 않습니다');
    }
    // 비밀번호가 없는 계정은 비밀번호 검증과 묶지 말고 먼저 거부한다 (|| 단락 평가로 통과되는 실수 방지)
    if (!account.passwordHash) {
      throw new UnauthorizedException('이메일 또는 비밀번호가 올바르지 않습니다');
    }
    if (!(await argon2.verify(account.passwordHash, dto.password))) {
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

  // 사용자가 활성 상태이고 활성 소속이 하나 이상 있어야 로그인·재발급할 수 있다
  private async assertCanSignIn(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, _count: { select: { memberships: { where: { status: 'ACTIVE' } } } } },
    });
    if (!user || user.status !== 'ACTIVE' || user._count.memberships === 0) {
      throw new ForbiddenException('사용할 수 없는 계정입니다');
    }
  }
}
