import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { CompanyBankAccount, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../utils/prisma.util.js';
import { CreateBankAccountDto } from './dto/create-bank-account.dto.js';
import { UpdateBankAccountDto } from './dto/update-bank-account.dto.js';

// 우리 회사의 입금 계좌. 모든 조회·수정은 companyId로 범위를 좁힌다
@Injectable()
export class BankAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  // 기본 계좌가 없으면 새 계좌가 기본 계좌가 된다
  async create(companyId: string, dto: CreateBankAccountDto): Promise<CompanyBankAccount> {
    return this.prisma
      .$transaction(async (tx) => {
        await this.lockCompany(tx, companyId);
        const primary = await tx.companyBankAccount.findFirst({
          where: { companyId, isPrimary: true },
          select: { id: true },
        });
        return tx.companyBankAccount.create({ data: { ...dto, companyId, isPrimary: !primary } });
      })
      .catch(this.rethrowDuplicate);
  }

  // 기본 계좌, 사용 중, 사용 중지 순. 같으면 등록 순
  list(companyId: string): Promise<CompanyBankAccount[]> {
    return this.prisma.companyBankAccount.findMany({
      where: { companyId },
      orderBy: [{ isPrimary: 'desc' }, { isActive: 'desc' }, { createdAt: 'asc' }],
    });
  }

  // 기본 계좌로 정하면 앞의 기본 계좌는 풀린다. 기본 계좌를 사용 중지하면 기본 계좌가 없는 상태가 된다
  async update(companyId: string, id: string, dto: UpdateBankAccountDto): Promise<CompanyBankAccount> {
    return this.prisma
      .$transaction(async (tx) => {
        await this.lockCompany(tx, companyId);
        const account = await tx.companyBankAccount.findFirst({ where: { id, companyId } });
        if (!account) throw new NotFoundException('계좌를 찾을 수 없습니다');
        const isActive = dto.isActive ?? account.isActive;
        if (dto.isPrimary) {
          if (!isActive) throw new ConflictException('사용 중지한 계좌는 기본 계좌로 정할 수 없습니다');
          await tx.companyBankAccount.updateMany({
            where: { companyId, isPrimary: true, id: { not: id } },
            data: { isPrimary: false },
          });
        }
        return tx.companyBankAccount.update({
          where: { id },
          data: { ...dto, isPrimary: isActive && (dto.isPrimary ?? account.isPrimary) },
        });
      })
      .catch(this.rethrowDuplicate);
  }

  // 동시에 바꿔도 기본 계좌가 둘이 되지 않게 회사 단위로 줄을 세운다
  private async lockCompany(tx: Prisma.TransactionClient, companyId: string) {
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId}::uuid FOR NO KEY UPDATE`;
  }

  // 같은 은행의 같은 계좌번호 (uk_company_bank_accounts_number)
  private rethrowDuplicate(e: unknown): never {
    if (isUniqueViolation(e, 'uk_company_bank_accounts_number')) {
      throw new ConflictException('이미 등록한 계좌입니다');
    }
    throw e;
  }
}
