import { ConflictException, Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SignupDto } from './dto/signup.dto.js';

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

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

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
}
