import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MemberRole, RefreshToken } from '../generated/prisma/client.js';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_MS } from './auth.constants.js';
import type { AccessTokenPayload, ClientInfo } from './auth.types.js';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export type RotateResult =
  | { status: 'ok'; token: string; record: RefreshToken }
  | { status: 'invalid' } // 없는 토큰 또는 만료
  | { status: 'reused'; userId: string }; // 이미 폐기된 토큰이 다시 쓰임

@Injectable()
export class TokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  signAccessToken(userId: string, company: { id: string; role: MemberRole } | null): Promise<string> {
    const payload: AccessTokenPayload = { sub: userId };
    if (company) {
      payload.cid = company.id;
      payload.role = company.role;
    }
    return this.jwt.signAsync(payload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS });
  }

  verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwt.verifyAsync<AccessTokenPayload>(token);
  }

  // 새 로그인: 새 family로 Refresh Token 발급
  async issueRefreshToken(userId: string, companyId: string | null, client: ClientInfo) {
    return this.createRefreshToken({ userId, companyId, familyId: randomUUID(), client });
  }

  findActive(token: string) {
    return this.prisma.refreshToken.findFirst({
      where: { tokenHash: sha256(token), revokedAt: null, expiresAt: { gt: new Date() } },
    });
  }

  /**
   * Refresh Token을 1회 사용 처리하고 같은 family의 새 토큰을 발급한다 (FR-05 rotation).
   * companyId를 주면 새 토큰의 선택 사업자를 바꾼다 (FR-03, FR-04).
   */
  async rotate(token: string, client: ClientInfo, companyId?: string | null): Promise<RotateResult> {
    const now = new Date();
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!record) return { status: 'invalid' };
    if (record.revokedAt) return { status: 'reused', userId: record.userId };
    if (record.expiresAt <= now) return { status: 'invalid' };

    // 동시에 같은 토큰으로 두 번 요청해도 하나만 성공하도록 조건부로 폐기한다
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (claimed.count === 0) return { status: 'reused', userId: record.userId };

    const next = await this.createRefreshToken({
      userId: record.userId,
      companyId: companyId === undefined ? record.companyId : companyId,
      familyId: record.familyId,
      client,
    });
    return { status: 'ok', ...next };
  }

  async revoke(token: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async createRefreshToken(args: {
    userId: string;
    companyId: string | null;
    familyId: string;
    client: ClientInfo;
  }) {
    const token = randomBytes(32).toString('base64url');
    const record = await this.prisma.refreshToken.create({
      data: {
        tokenHash: sha256(token),
        familyId: args.familyId,
        userId: args.userId,
        companyId: args.companyId,
        ip: args.client.ip,
        userAgent: args.client.userAgent,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });
    return { token, record };
  }
}
