import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Payment, Prisma } from '../generated/prisma/client.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { Allocation, OpenInvoice, PaymentItem, PaymentList } from '../interfaces/payment.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { allocateInOrder } from '../utils/payment.util.js';
import { monthStart, nextMonthStart } from '../utils/rental-fee.util.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { ListPaymentsDto } from './dto/list-payments.dto.js';
import { PaymentAllocationsDto } from './dto/payment-allocations.dto.js';

// 거래처에게 받은 돈과 그 돈을 쓴 청구서. 모든 조회·수정은 companyId로 범위를 좁힌다
@Injectable()
export class PaymentsService {
  private static readonly ACTOR_SELECT = { select: { id: true, user: { select: { name: true } } } } as const;
  private static readonly PAYMENT_SELECT = {
    id: true,
    receivedOn: true,
    amount: true,
    method: true,
    memo: true,
    createdAt: true,
    canceledAt: true,
    partner: { select: { id: true, name: true } },
    bankAccount: { select: { id: true, bankName: true, accountNumber: true, alias: true } },
    actorMember: PaymentsService.ACTOR_SELECT,
    canceledByMember: PaymentsService.ACTOR_SELECT,
    allocations: {
      select: { invoiceId: true, amount: true, invoice: { select: { month: true } } },
      orderBy: { invoice: { month: 'asc' } },
    },
  } satisfies Prisma.PaymentSelect;

  constructor(private readonly prisma: PrismaService) {}

  async create(member: AuthMember, dto: CreatePaymentDto): Promise<PaymentItem> {
    const { companyId, memberId: actorMemberId } = member;
    const { allocations, receivedOn, ...data } = dto;
    if (receivedOn > todayInKorea()) throw new BadRequestException('앞으로의 날짜로는 기록할 수 없습니다');
    const partner = await this.prisma.partner.findFirst({
      where: { id: dto.partnerId, companyId },
      select: { id: true },
    });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    await this.assertBankAccount(companyId, dto.bankAccountId);

    const id = await this.prisma.$transaction(async (tx) => {
      const invoices = await this.lockOpenInvoices(tx, companyId, partner.id);
      if (allocations) this.assertAllocations(dto.amount, allocations, invoices);
      const payment = await tx.payment.create({
        data: { ...data, companyId, actorMemberId, receivedOn: new Date(`${receivedOn}T00:00:00Z`) },
        select: { id: true },
      });
      await this.saveAllocations(
        tx,
        { id: payment.id, companyId, partnerId: partner.id },
        allocations ?? allocateInOrder(dto.amount, invoices),
      );
      return payment.id;
    });
    return this.get(companyId, id);
  }

  // 받은 날 최신순. 취소한 입금도 포함한다
  async list(companyId: string, query: ListPaymentsDto): Promise<PaymentList> {
    const where: Prisma.PaymentWhereInput = {
      companyId,
      partnerId: query.partnerId,
      ...(query.month && { receivedOn: { gte: monthStart(query.month), lt: nextMonthStart(query.month) } }),
      ...(query.q && { partner: { name: { contains: query.q, mode: 'insensitive' as const } } }),
    };
    const [payments, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        select: PaymentsService.PAYMENT_SELECT,
        orderBy: [{ receivedOn: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items: payments.map(this.toItem), total, page: query.page, size: query.size };
  }

  // 받은 돈을 쓸 청구서를 다시 정한다. 남은 돈을 나중에 확정한 청구서에 쓸 때도 이것으로 한다
  async reallocate(companyId: string, id: string, dto: PaymentAllocationsDto): Promise<PaymentItem> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await this.lockPayment(tx, companyId, id);
      await tx.paymentAllocation.deleteMany({ where: { paymentId: id } });
      const invoices = await this.lockOpenInvoices(tx, companyId, payment.partnerId);
      this.assertAllocations(payment.amount, dto.allocations, invoices);
      await this.saveAllocations(tx, payment, dto.allocations);
    });
    return this.get(companyId, id);
  }

  // 청구서에 쓴 돈을 모두 되돌린다. 입금 기록은 취소한 때와 직원을 남기고 지우지 않는다
  async cancel(member: AuthMember, id: string): Promise<PaymentItem> {
    const { companyId, memberId: canceledByMemberId } = member;
    await this.prisma.$transaction(async (tx) => {
      await this.lockPayment(tx, companyId, id);
      await tx.paymentAllocation.deleteMany({ where: { paymentId: id } });
      await tx.payment.update({ where: { id }, data: { canceledAt: new Date(), canceledByMemberId } });
    });
    return this.get(companyId, id);
  }

  private async get(companyId: string, id: string): Promise<PaymentItem> {
    return this.toItem(
      await this.prisma.payment.findFirstOrThrow({ where: { id, companyId }, select: PaymentsService.PAYMENT_SELECT }),
    );
  }

  private toItem(
    this: void,
    payment: Prisma.PaymentGetPayload<{ select: typeof PaymentsService.PAYMENT_SELECT }>,
  ): PaymentItem {
    const allocations = payment.allocations.map(({ invoice, ...rest }) => ({ ...rest, month: invoice.month }));
    const used = allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
    return { ...payment, allocations, unusedAmount: payment.canceledAt ? 0 : payment.amount - used };
  }

  private async assertBankAccount(companyId: string, id?: string | null) {
    if (!id) return;
    const account = await this.prisma.companyBankAccount.findFirst({ where: { id, companyId } });
    if (!account) throw new NotFoundException('계좌를 찾을 수 없습니다');
    if (!account.isActive) throw new ConflictException('사용 중지한 계좌입니다');
  }

  // 취소하지 않은 입금을 잠근다. 청구서도 잠글 때는 입금을 먼저 잠근다
  private async lockPayment(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<Payment> {
    await tx.$queryRaw`
      SELECT id FROM payments WHERE id = ${id}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    const payment = await tx.payment.findFirst({ where: { id, companyId } });
    if (!payment) throw new NotFoundException('입금 기록을 찾을 수 없습니다');
    if (payment.canceledAt) throw new ConflictException('이미 취소한 입금입니다');
    return payment;
  }

  // 거래처의 다 받지 못한 청구서를 오래된 순으로. 동시에 채우거나 확정을 취소하지 못하게 청구서를 잠근다
  private async lockOpenInvoices(
    tx: Prisma.TransactionClient,
    companyId: string,
    partnerId: string,
  ): Promise<OpenInvoice[]> {
    await tx.$queryRaw`
      SELECT id FROM rental_invoices
      WHERE company_id = ${companyId}::uuid AND partner_id = ${partnerId}::uuid
      ORDER BY month
      FOR UPDATE`;
    const invoices = await tx.rentalInvoice.findMany({
      where: { companyId, partnerId },
      select: { id: true, totalAmount: true, allocations: { select: { amount: true } } },
      orderBy: { month: 'asc' },
    });
    return invoices
      .map(({ id, totalAmount, allocations }) => ({
        id,
        unpaidAmount: totalAmount - allocations.reduce((sum, allocation) => sum + allocation.amount, 0),
      }))
      .filter((invoice) => invoice.unpaidAmount > 0);
  }

  private assertAllocations(amount: number, allocations: Allocation[], invoices: OpenInvoice[]) {
    if (allocations.reduce((sum, allocation) => sum + allocation.amount, 0) > amount) {
      throw new BadRequestException('청구서에 쓴 금액이 입금액보다 많습니다');
    }
    const unpaid = new Map(invoices.map((invoice) => [invoice.id, invoice.unpaidAmount]));
    if (allocations.some((allocation) => allocation.amount > (unpaid.get(allocation.invoiceId) ?? 0))) {
      throw new ConflictException('청구서의 남은 금액보다 많이 쓸 수 없습니다. 남은 금액을 다시 확인하세요');
    }
  }

  private async saveAllocations(
    tx: Prisma.TransactionClient,
    payment: { id: string; companyId: string; partnerId: string },
    allocations: Allocation[],
  ) {
    const { id: paymentId, companyId, partnerId } = payment;
    await tx.paymentAllocation.createMany({
      data: allocations.map(({ invoiceId, amount }) => ({ invoiceId, amount, paymentId, companyId, partnerId })),
    });
  }
}
