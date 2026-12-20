import { ConflictException, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import * as argon2 from 'argon2';

import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import type { BusinessStatusService } from './business-status.service.js';
import type { SignupDto } from './dto/signup.dto.js';
import type { TokenService } from './token.service.js';

// driver adapter가 내는 P2002와 같은 모양
function uniqueViolation(index: string) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { driverAdapterError: { cause: { kind: 'UniqueConstraintViolation', constraint: { index } } } },
  });
}

// 계속사업자로 확인되는 상태
const activeBusiness = { assertActive: () => Promise.resolve() } as unknown as BusinessStatusService;

// 같은 이메일의 사용자가 없는 상태
const noUser = { user: { findFirst: () => Promise.resolve(null) } };

function serviceThatThrows(error: unknown) {
  const prisma = { ...noUser, $transaction: () => Promise.reject(error) } as unknown as PrismaService;
  return new AuthService(prisma, {} as TokenService, activeBusiness);
}

const dto = { email: 'owner@example.com', password: 'password1234', name: '김대표', company: {} } as SignupDto;

describe('AuthService.signup', () => {
  it('가입이 커밋된 뒤 토큰을 발급해 바로 로그인시킨다', async () => {
    const order: string[] = [];
    const prisma = {
      ...noUser,
      $transaction: () => {
        order.push('commit');
        return Promise.resolve('u1');
      },
    } as unknown as PrismaService;
    const tokens = {
      issueTokens: vi.fn().mockImplementation(() => {
        order.push('issueTokens');
        return Promise.resolve({ accessToken: 'a', refreshToken: 'r' });
      }),
    };
    const service = new AuthService(prisma, tokens as unknown as TokenService, activeBusiness);

    await expect(service.signup(dto)).resolves.toEqual({ accessToken: 'a', refreshToken: 'r' });
    expect(tokens.issueTokens).toHaveBeenCalledWith('u1');
    expect(order).toEqual(['commit', 'issueTokens']);
  });

  it('가입에 실패하면 토큰을 발급하지 않는다', async () => {
    const tokens = { issueTokens: vi.fn() };
    const prisma = { ...noUser, $transaction: () => Promise.reject(uniqueViolation('uk_accounts_provider_user')) };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      tokens as unknown as TokenService,
      activeBusiness,
    );

    await expect(service.signup(dto)).rejects.toBeInstanceOf(ConflictException);
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  });

  it('같은 이메일의 사용자(소셜 가입 포함)가 있으면 아무것도 만들지 않고 409', async () => {
    const transaction = vi.fn();
    const prisma = { user: { findFirst: () => Promise.resolve({ id: 'u1' }) }, $transaction: transaction };
    const service = new AuthService(prisma as unknown as PrismaService, {} as TokenService, activeBusiness);

    await expect(service.signup(dto)).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('계속사업자가 아니면 아무것도 만들지 않는다', async () => {
    const transaction = vi.fn();
    const prisma = { ...noUser, $transaction: transaction };
    const closed = { assertActive: () => Promise.reject(new UnprocessableEntityException()) };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      {} as TokenService,
      closed as unknown as BusinessStatusService,
    );

    await expect(service.signup(dto)).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('계정 이메일 유니크 위반이면 409로 바꾼다', async () => {
    await expect(serviceThatThrows(uniqueViolation('uk_accounts_provider_user')).signup(dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('동시 가입으로 사용자 이메일 유니크 위반이 나면 409로 바꾼다', async () => {
    await expect(serviceThatThrows(uniqueViolation('uk_users_active_email')).signup(dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('다른 유니크 위반은 그대로 던진다', async () => {
    const error = uniqueViolation('uk_companies_verified_biz_reg_no');
    await expect(serviceThatThrows(error).signup(dto)).rejects.toBe(error);
  });
});

describe('AuthService.login', () => {
  it('비밀번호 해시가 없는 계정은 토큰을 발급하지 않고 401', async () => {
    const prisma = {
      account: { findUnique: () => Promise.resolve({ id: 'a', userId: 'u', passwordHash: null }) },
    } as unknown as PrismaService;
    const tokens = { issueTokens: vi.fn() };
    const service = new AuthService(prisma, tokens as unknown as TokenService, activeBusiness);

    await expect(service.login({ email: 'owner@example.com', password: 'anything' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  });

  function loginService(account: unknown) {
    const prisma = {
      account: { findUnique: () => Promise.resolve(account), update: vi.fn() },
      user: { findUnique: () => Promise.resolve({ status: 'ACTIVE', _count: { memberships: 1 } }) },
    } as unknown as PrismaService;
    const tokens = { issueTokens: vi.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }) };
    return { service: new AuthService(prisma, tokens as unknown as TokenService, activeBusiness), tokens };
  }

  it('계정이 없으면 401', async () => {
    const { service, tokens } = loginService(null);
    await expect(service.login({ email: 'none@example.com', password: 'x' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  });

  it('비밀번호가 틀리면 401', async () => {
    const passwordHash = await argon2.hash('right-password');
    const { service, tokens } = loginService({ id: 'a', userId: 'u', passwordHash });
    await expect(service.login({ email: 'owner@example.com', password: 'wrong' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  });

  it('비밀번호가 맞으면 토큰을 발급한다', async () => {
    const passwordHash = await argon2.hash('right-password');
    const { service, tokens } = loginService({ id: 'a', userId: 'u', passwordHash });
    await expect(service.login({ email: 'owner@example.com', password: 'right-password' })).resolves.toEqual({
      accessToken: 'a',
      refreshToken: 'r',
    });
    expect(tokens.issueTokens).toHaveBeenCalledWith('u');
  });
});
