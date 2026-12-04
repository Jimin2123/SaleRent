import { ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginFailReason } from '../generated/prisma/enums.js';
import { ACCESS_TOKEN_TTL_SECONDS, AUTH_ERROR, LOCK_DURATION_MS, MAX_FAILED_LOGIN } from './auth.constants.js';
import type { ClientInfo, CompanySummary } from './auth.types.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  user: { id: string; name: string; email: string };
  companies: CompanySummary[];
  selectedCompany: CompanySummary | null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  /** FR-01, FR-02, FR-03, NFR-03: 이메일 + 비밀번호 로그인 */
  async login(rawEmail: string, password: string, client: ClientInfo): Promise<AuthResult> {
    const email = normalizeEmail(rawEmail);
    const account = await this.prisma.account.findUnique({
      where: { provider_providerUserId: { provider: 'LOCAL', providerUserId: email } },
      include: { user: true },
    });

    // 없는 계정·탈퇴 계정은 틀린 비밀번호와 같은 응답 (해시 계산도 똑같이 해서 응답 시간 차이를 없앤다)
    if (!account || !account.passwordHash || account.user.status === 'WITHDRAWN') {
      await this.passwords.verifyDummy(password);
      await this.recordLogin(email, account?.userId ?? null, client, account ? 'USER_WITHDRAWN' : 'UNKNOWN_EMAIL');
      throw invalidCredentials();
    }

    const now = new Date();
    if (account.lockedUntil && account.lockedUntil > now) {
      await this.recordLogin(email, account.userId, client, 'LOCKED');
      throw new HttpException(
        {
          statusCode: HttpStatus.LOCKED,
          code: 'ACCOUNT_LOCKED',
          message: AUTH_ERROR.ACCOUNT_LOCKED,
          lockedUntil: account.lockedUntil,
        },
        HttpStatus.LOCKED,
      );
    }

    if (!(await this.passwords.verify(account.passwordHash, password))) {
      const updated = await this.prisma.account.update({
        where: { id: account.id },
        data: { failedLoginCount: { increment: 1 } },
      });
      if (updated.failedLoginCount >= MAX_FAILED_LOGIN) {
        await this.prisma.account.update({
          where: { id: account.id },
          data: { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCK_DURATION_MS) },
        });
      }
      await this.recordLogin(email, account.userId, client, 'WRONG_PASSWORD');
      throw invalidCredentials();
    }

    // 비밀번호가 맞을 때만 정지 사실을 알려준다 (FR-02)
    if (account.user.status === 'SUSPENDED') {
      await this.prisma.account.update({ where: { id: account.id }, data: { failedLoginCount: 0, lockedUntil: null } });
      await this.recordLogin(email, account.userId, client, 'USER_SUSPENDED');
      throw new ForbiddenException({ statusCode: 403, code: 'USER_SUSPENDED', message: AUTH_ERROR.USER_SUSPENDED });
    }

    await this.prisma.account.update({
      where: { id: account.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
    });

    const companies = await this.listCompanies(account.userId);
    // 소속이 1개면 자동 선택, 0개·2개 이상이면 선택하지 않음 (FR-03)
    const selectedCompany = companies.length === 1 ? companies[0] : null;

    const refresh = await this.tokens.issueRefreshToken(account.userId, selectedCompany?.id ?? null, client);
    await this.recordLogin(email, account.userId, client, null);

    return {
      accessToken: await this.tokens.signAccessToken(account.userId, selectedCompany),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: refresh.token,
      user: { id: account.user.id, name: account.user.name, email },
      companies,
      selectedCompany,
    };
  }

  /** FR-05: Refresh Token rotation. 재사용이 감지되면 그 사용자의 모든 Refresh Token을 폐기한다 */
  async refresh(refreshToken: string | undefined, client: ClientInfo): Promise<AuthResult> {
    return this.rotateAndBuild(refreshToken, client);
  }

  /** FR-03, FR-04: 사업자 선택·전환. 새 companyId로 토큰을 재발급한다 */
  async selectCompany(
    userId: string,
    companyId: string,
    refreshToken: string | undefined,
    client: ClientInfo,
  ): Promise<AuthResult> {
    const companies = await this.listCompanies(userId);
    if (!companies.some((c) => c.id === companyId)) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'COMPANY_NOT_AVAILABLE',
        message: AUTH_ERROR.COMPANY_NOT_AVAILABLE,
      });
    }
    return this.rotateAndBuild(refreshToken, client, { userId, companyId });
  }

  /** FR-06: 현재 기기의 Refresh Token 폐기 */
  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) await this.tokens.revoke(refreshToken);
  }

  async me(userId: string, companyId: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { accounts: { where: { provider: 'LOCAL' }, select: { providerUserId: true } } },
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException(AUTH_ERROR.INVALID_ACCESS_TOKEN);
    const companies = await this.listCompanies(userId);
    return {
      user: { id: user.id, name: user.name, email: user.accounts[0]?.providerUserId ?? user.email ?? '' },
      companies,
      selectedCompany: companies.find((c) => c.id === companyId) ?? null,
    };
  }

  /** 선택 가능한 사업자: 소속 ACTIVE + 사업자 ACTIVE (정지·폐업 사업자는 숨김, 미결정 Q4) */
  async listCompanies(userId: string): Promise<CompanySummary[]> {
    const memberships = await this.prisma.companyMember.findMany({
      where: { userId, status: 'ACTIVE', company: { status: 'ACTIVE' } },
      include: { company: { select: { id: true, name: true } } },
      orderBy: { joinedAt: 'asc' },
    });
    return memberships.map((m) => ({ id: m.company.id, name: m.company.name, role: m.role }));
  }

  private async rotateAndBuild(
    refreshToken: string | undefined,
    client: ClientInfo,
    select?: { userId: string; companyId: string },
  ): Promise<AuthResult> {
    if (!refreshToken) throw invalidRefresh();

    // 사업자 선택은 토큰 주인과 Access Token 주인이 같을 때만
    if (select) {
      const current = await this.tokens.findActive(refreshToken);
      if (!current || current.userId !== select.userId) throw invalidRefresh();
    }

    const rotated = await this.tokens.rotate(refreshToken, client, select?.companyId);
    if (rotated.status === 'reused') {
      await this.tokens.revokeAllForUser(rotated.userId);
      throw invalidRefresh();
    }
    if (rotated.status === 'invalid') throw invalidRefresh();

    const { record, token } = rotated;
    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
      include: { accounts: { where: { provider: 'LOCAL' }, select: { providerUserId: true } } },
    });
    // 로그인 이후 정지·탈퇴된 사용자는 재발급하지 않는다
    if (!user || user.status !== 'ACTIVE') {
      await this.tokens.revokeAllForUser(record.userId);
      throw invalidRefresh();
    }

    const companies = await this.listCompanies(user.id);
    // 토큰에 기억된 사업자가 더 이상 선택 불가하면, 소속이 1개일 때만 그것으로 자동 선택
    let selectedCompany = companies.find((c) => c.id === record.companyId) ?? null;
    if (!selectedCompany && companies.length === 1) selectedCompany = companies[0];
    if ((selectedCompany?.id ?? null) !== record.companyId) {
      await this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { companyId: selectedCompany?.id ?? null },
      });
    }

    return {
      accessToken: await this.tokens.signAccessToken(user.id, selectedCompany),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: token,
      user: { id: user.id, name: user.name, email: user.accounts[0]?.providerUserId ?? user.email ?? '' },
      companies,
      selectedCompany,
    };
  }

  /** FR-10: 로그인 시도 이력 (성공이면 reason = null) */
  private async recordLogin(
    email: string,
    userId: string | null,
    client: ClientInfo,
    reason: LoginFailReason | null,
  ): Promise<void> {
    await this.prisma.loginHistory.create({
      data: {
        userId,
        attemptedEmail: email.slice(0, 255),
        provider: 'LOCAL',
        success: reason === null,
        failReason: reason,
        ip: client.ip,
        userAgent: client.userAgent,
      },
    });
  }
}

function invalidCredentials() {
  return new UnauthorizedException({
    statusCode: 401,
    code: 'INVALID_CREDENTIALS',
    message: AUTH_ERROR.INVALID_CREDENTIALS,
  });
}

function invalidRefresh() {
  return new UnauthorizedException({
    statusCode: 401,
    code: 'INVALID_REFRESH_TOKEN',
    message: AUTH_ERROR.INVALID_REFRESH_TOKEN,
  });
}
