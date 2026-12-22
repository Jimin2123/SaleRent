import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type {
  RentalInvoiceContract,
  RentalInvoiceDetail,
  RentalInvoiceList,
} from '../interfaces/rental-invoice.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { currentMonth, monthStart, nextMonthStart, shiftMonth } from '../utils/rental-fee.util.js';
import { calculateInvoice, groupBy, invoiceDueDate } from '../utils/rental-invoice.util.js';
import { ConfirmInvoicesDto } from './dto/confirm-invoices.dto.js';
import { ListRentalInvoicesDto } from './dto/list-rental-invoices.dto.js';

// 거래처별 월 청구서. 모든 조회·수정은 companyId로 범위를 좁힌다
// 확정하기 전에는 저장하지 않고 늘 지금의 계약과 검침으로 계산한다
@Injectable()
export class RentalInvoicesService {
  // 금액 칸(Int)에 담을 수 있는 가장 큰 값
  private static readonly MAX_AMOUNT = 2_147_483_647;

  constructor(private readonly prisma: PrismaService) {}

  async list(companyId: string, query: ListRentalInvoicesDto): Promise<RentalInvoiceList> {
    const partner = query.q ? { name: { contains: query.q, mode: 'insensitive' as const } } : undefined;
    const all = await this.load(this.prisma, companyId, query.month, partner);
    const filtered = all.filter((invoice) => !query.status || invoice.status === query.status);
    const start = (query.page - 1) * query.size;
    return {
      items: filtered.slice(start, start + query.size).map(({ contracts, missing, month: _month, ...head }) => ({
        ...head,
        deviceCount: contracts.reduce((count, contract) => count + contract.lines.length, 0),
        missingCount: new Set(missing.map((reading) => reading.itemId)).size,
      })),
      total: filtered.length,
      page: query.page,
      size: query.size,
      partnerCount: all.length,
      confirmedCount: all.filter((invoice) => invoice.status === 'CONFIRMED').length,
      totalAmount: all.reduce((sum, invoice) => sum + invoice.totalAmount, 0),
    };
  }

  async get(companyId: string, partnerId: string, month: string): Promise<RentalInvoiceDetail> {
    const [invoice] = await this.load(this.prisma, companyId, month, { id: partnerId });
    if (!invoice) throw new NotFoundException('이 달에 청구할 장비가 없습니다');
    return invoice;
  }

  // 한 거래처라도 확정할 수 없으면 아무것도 확정하지 않는다
  async confirm(member: AuthMember, dto: ConfirmInvoicesDto): Promise<void> {
    const { companyId, memberId: actorMemberId } = member;
    await this.prisma.$transaction(async (tx) => {
      await this.lockContracts(tx, companyId, dto.partnerIds);
      const invoices = await this.load(tx, companyId, dto.month, { id: { in: dto.partnerIds } });
      if (invoices.length !== dto.partnerIds.length) {
        throw new NotFoundException('이 달에 청구할 장비가 없는 거래처가 있습니다');
      }
      for (const { partner, status, missing, totalAmount } of invoices) {
        if (status === 'CONFIRMED') throw new ConflictException(`${partner.name}: 이미 확정한 청구서입니다`);
        if (missing.length > 0) {
          const [{ assetNo, month }] = missing;
          throw new ConflictException(`${partner.name}: ${assetNo}의 ${month} 검침이 없어 확정할 수 없습니다`);
        }
        if (totalAmount > RentalInvoicesService.MAX_AMOUNT) {
          throw new ConflictException(`${partner.name}: 금액이 너무 큽니다. 카운터와 요금을 확인하세요`);
        }
      }
      await tx.rentalInvoice.createMany({
        data: invoices.map(({ partner, contracts, dueDate, supplyAmount, vatAmount, totalAmount }) => ({
          companyId,
          actorMemberId,
          partnerId: partner.id,
          month: monthStart(dto.month),
          dueDate,
          supplyAmount,
          vatAmount,
          totalAmount,
          contracts: contracts as unknown as Prisma.InputJsonValue,
        })),
      });
    });
  }

  async cancel(companyId: string, partnerId: string, month: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // 확인하는 동안 입금이 기록되지 않게 청구서를 잠근다
      const [invoice] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM rental_invoices
        WHERE company_id = ${companyId}::uuid AND partner_id = ${partnerId}::uuid AND month = ${monthStart(month)}::date
        FOR UPDATE`;
      if (!invoice) throw new NotFoundException('확정한 청구서가 없습니다');
      const paid = await tx.paymentAllocation.findFirst({ where: { invoiceId: invoice.id }, select: { id: true } });
      if (paid) throw new ConflictException('입금이 기록된 청구서입니다. 입금을 먼저 취소하세요');
      await tx.rentalInvoice.delete({ where: { id: invoice.id } });
    });
  }

  // 그 달의 거래처별 청구서를 거래처 이름순으로. 확정한 거래처는 저장한 값, 나머지는 계산한 값
  private async load(
    db: Prisma.TransactionClient,
    companyId: string,
    month: string,
    partner?: Prisma.PartnerWhereInput,
  ): Promise<RentalInvoiceDetail[]> {
    if (month > currentMonth()) throw new BadRequestException('앞으로의 달은 청구할 수 없습니다');
    const start = monthStart(month);
    const partnerSelect = { select: { id: true, name: true } };
    const saved = await db.rentalInvoice.findMany({
      where: { companyId, month: start, partner },
      include: { partner: partnerSelect, allocations: { select: { amount: true } } },
    });
    const items = await db.rentalContractItem.findMany({
      where: {
        companyId,
        partnerId: { notIn: saved.map((invoice) => invoice.partnerId) },
        contract: { partner },
        dispatchedAt: { lt: nextMonthStart(month) },
        OR: [{ returnedAt: null }, { returnedAt: { gte: start } }],
      },
      include: {
        contract: { include: { partner: partnerSelect } },
        asset: { select: { assetNo: true, product: { select: { name: true } } } },
        site: { select: { name: true } },
        readings: { where: { month: { in: [shiftMonth(start, -1), start] } } },
        feeChanges: { where: { effectiveMonth: { lte: start } } },
      },
    });
    const { paymentDueMonth } = await db.company.findUniqueOrThrow({
      where: { id: companyId },
      select: { paymentDueMonth: true },
    });
    const drafts = groupBy(items, (item) => item.partnerId).map((lines) => {
      const calculated = calculateInvoice(month, lines);
      return {
        month,
        partner: lines[0].contract.partner,
        status: 'DRAFT' as const,
        confirmedAt: null,
        paidAmount: 0,
        dueDate: invoiceDueDate(month, calculated.contracts, paymentDueMonth),
        ...calculated,
      };
    });
    const confirmed = saved.map((invoice) => ({
      month,
      partner: invoice.partner,
      status: 'CONFIRMED' as const,
      confirmedAt: invoice.confirmedAt,
      paidAmount: invoice.allocations.reduce((sum, allocation) => sum + allocation.amount, 0),
      dueDate: invoice.dueDate,
      supplyAmount: invoice.supplyAmount,
      vatAmount: invoice.vatAmount,
      totalAmount: invoice.totalAmount,
      contracts: invoice.contracts as unknown as RentalInvoiceContract[],
      missing: [],
    }));
    return [...confirmed, ...drafts].sort(
      (a, b) => a.partner.name.localeCompare(b.partner.name, 'ko') || a.partner.id.localeCompare(b.partner.id),
    );
  }

  // 계산하는 동안 검침·출고·반납·요금이 바뀌지 않게 계약을 잠근다. 다른 곳과 같이 나중 계약번호부터 잠근다
  private async lockContracts(tx: Prisma.TransactionClient, companyId: string, partnerIds: string[]) {
    await tx.$queryRaw`
      SELECT id FROM rental_contracts
      WHERE company_id = ${companyId}::uuid AND partner_id = ANY(${partnerIds}::uuid[])
      ORDER BY contract_no DESC
      FOR UPDATE`;
  }
}
