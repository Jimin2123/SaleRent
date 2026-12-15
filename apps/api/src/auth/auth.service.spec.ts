import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import type { TokenService } from './token.service.js';
import type { SignupDto } from './dto/signup.dto.js';

// driver adapter가 내는 P2002와 같은 모양
function uniqueViolation(index: string) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { driverAdapterError: { cause: { kind: 'UniqueConstraintViolation', constraint: { index } } } },
  });
}

function serviceThatThrows(error: unknown) {
  const prisma = { $transaction: () => Promise.reject(error) } as unknown as PrismaService;
  return new AuthService(prisma, {} as TokenService);
}

const dto = { email: 'owner@example.com', password: 'password1234', name: '김대표', company: {} } as SignupDto;

describe('AuthService.signup', () => {
  it('계정 이메일 유니크 위반이면 409로 바꾼다', async () => {
    await expect(serviceThatThrows(uniqueViolation('uk_accounts_provider_user')).signup(dto)).rejects.toBeInstanceOf(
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
    const service = new AuthService(prisma, tokens as unknown as TokenService);

    await expect(service.login({ email: 'owner@example.com', password: 'anything' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(tokens.issueTokens).not.toHaveBeenCalled();
  });
});
