import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { Payment, Prisma } from '../generated/prisma/client.js';
import type { PaymentMethod } from '../generated/prisma/enums.js';
import type { AuthMember } from '../interfaces/auth.interface.js';
import type { Allocation, OpenDocument, PaymentItem, PaymentList } from '../interfaces/payment.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { allocateInOrder, targetId } from '../utils/payment.util.js';
import { monthStart, nextMonthStart } from '../utils/rental-fee.util.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { ListPaymentsDto } from './dto/list-payments.dto.js';
import { PaymentAllocationsDto } from './dto/payment-allocations.dto.js';

// 거래처에게 받은 돈과 그 돈을 쓴 청구서, 판매, AS. 모든 조회·수정은 companyId로 범위를 좁힌다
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
      select: {
        invoiceId: true,
        saleId: true,
        serviceRequestId: true,
        amount: true,
        invoice: { select: { month: true } },
        sale: { select: { saleNo: true } },
        serviceRequest: { select: { symptom: true, closedAt: true } },
      },
      orderBy: [{ invoice: { month: 'asc' } }, { sale: { saleNo: 'asc' } }, { serviceRequest: { closedAt: 'asc' } }],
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
      const documents = await this.lockOpenDocuments(tx, companyId, partner.id);
      if (allocations) this.assertAllocations(dto.amount, allocations, documents);
      const payment = await tx.payment.create({
        data: { ...data, companyId, actorMemberId, receivedOn: new Date(`${receivedOn}T00:00:00Z`) },
        select: { id: true },
      });
      await this.saveAllocations(
        tx,
        { id: payment.id, companyId, partnerId: partner.id },
        allocations ?? allocateInOrder(dto.amount, documents),
      );
      return payment.id;
    });
    return this.get(companyId, id);
  }

  // 판매하면서 바로 받은 돈을 그 판매에 모두 쓴다. 0원 판매는 받은 돈이 없어 기록하지 않는다
  async recordSale(
    tx: Prisma.TransactionClient,
    member: AuthMember,
    sale: { id: string; partnerId: string; totalAmount: number; soldOn: Date },
    { method, bankAccountId }: { method: PaymentMethod; bankAccountId?: string | null },
  ): Promise<void> {
    const { companyId, memberId: actorMemberId } = member;
    const { partnerId, totalAmount: amount, soldOn: receivedOn } = sale;
    await this.assertBankAccount(companyId, bankAccountId);
    if (amount === 0) return;
    const { id } = await tx.payment.create({
      data: { companyId, actorMemberId, partnerId, amount, receivedOn, method, bankAccountId },
      select: { id: true },
    });
    await this.saveAllocations(tx, { id, companyId, partnerId }, [{ saleId: sale.id, amount }]);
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

  // 받은 돈을 쓸 청구서, 판매, AS를 다시 정한다. 남은 돈을 나중에 생긴 청구서나 판매, AS에 쓸 때도 이것으로 한다
  async reallocate(companyId: string, id: string, dto: PaymentAllocationsDto): Promise<PaymentItem> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await this.lockPayment(tx, companyId, id);
      await tx.paymentAllocation.deleteMany({ where: { paymentId: id } });
      const documents = await this.lockOpenDocuments(tx, companyId, payment.partnerId);
      this.assertAllocations(payment.amount, dto.allocations, documents);
      await this.saveAllocations(tx, payment, dto.allocations);
    });
    return this.get(companyId, id);
  }

  // 청구서, 판매, AS에 쓴 돈을 모두 되돌린다. 입금 기록은 취소한 때와 직원을 남기고 지우지 않는다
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
    const allocations = payment.allocations.map(({ invoice, sale, serviceRequest, ...rest }) => ({
      ...rest,
      month: invoice?.month ?? null,
      saleNo: sale?.saleNo ?? null,
      symptom: serviceRequest?.symptom ?? null,
      closedAt: serviceRequest?.closedAt ?? null,
    }));
    const used = allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
    return { ...payment, allocations, unusedAmount: payment.canceledAt ? 0 : payment.amount - used };
  }

  private async assertBankAccount(companyId: string, id?: string | null) {
    if (!id) return;
    const account = await this.prisma.companyBankAccount.findFirst({ where: { id, companyId } });
    if (!account) throw new NotFoundException('계좌를 찾을 수 없습니다');
    if (!account.isActive) throw new ConflictException('사용 중지한 계좌입니다');
  }

  // 취소하지 않은 입금을 잠근다. 청구서와 판매, AS도 잠글 때는 입금을 먼저 잠근다
  private async lockPayment(tx: Prisma.TransactionClient, companyId: string, id: string): Promise<Payment> {
    await tx.$queryRaw`
      SELECT id FROM payments WHERE id = ${id}::uuid AND company_id = ${companyId}::uuid FOR UPDATE`;
    const payment = await tx.payment.findFirst({ where: { id, companyId } });
    if (!payment) throw new NotFoundException('입금 기록을 찾을 수 없습니다');
    if (payment.canceledAt) throw new ConflictException('이미 취소한 입금입니다');
    return payment;
  }

  // 거래처의 다 받지 못한 청구서와 판매, 완료한 AS를 결제 기한이 빠른 순으로. 기한이 같으면 오래된 청구서, 판매, AS 순
  // 동시에 채우거나 취소하지 못하게 청구서, 판매, AS 순으로 잠근다
  private async lockOpenDocuments(
    tx: Prisma.TransactionClient,
    companyId: string,
    partnerId: string,
  ): Promise<OpenDocument[]> {
    await tx.$queryRaw`
      SELECT id FROM rental_invoices
      WHERE company_id = ${companyId}::uuid AND partner_id = ${partnerId}::uuid
      ORDER BY month
      FOR UPDATE`;
    await tx.$queryRaw`
      SELECT id FROM sales
      WHERE company_id = ${companyId}::uuid AND partner_id = ${partnerId}::uuid AND status <> 'CANCELED'
      ORDER BY sale_no
      FOR UPDATE`;
    await tx.$queryRaw`
      SELECT id FROM service_requests
      WHERE company_id = ${companyId}::uuid AND partner_id = ${partnerId}::uuid AND due_date IS NOT NULL
      ORDER BY id
      FOR UPDATE`;
    const select = { id: true, totalAmount: true, dueDate: true, allocations: { select: { amount: true } } } as const;
    const invoices = await tx.rentalInvoice.findMany({
      where: { companyId, partnerId },
      select,
      orderBy: { month: 'asc' },
    });
    const sales = await tx.sale.findMany({
      where: { companyId, partnerId, status: { not: 'CANCELED' } },
      select,
      orderBy: { saleNo: 'asc' },
    });
    const requests = await tx.serviceRequest.findMany({
      where: { companyId, partnerId, dueDate: { not: null } },
      select,
      orderBy: { closedAt: 'asc' },
    });
    return [
      ...invoices.map(({ id, ...invoice }) => ({ invoiceId: id, ...invoice })),
      ...sales.map(({ id, ...sale }) => ({ saleId: id, ...sale })),
      ...requests.map(({ id, ...request }) => ({ serviceRequestId: id, ...request })),
    ]
      .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())
      .map(({ totalAmount, dueDate: _dueDate, allocations, ...target }) => ({
        ...target,
        unpaidAmount: totalAmount - allocations.reduce((sum, allocation) => sum + allocation.amount, 0),
      }))
      .filter((document) => document.unpaidAmount > 0);
  }

  private assertAllocations(amount: number, allocations: Allocation[], documents: OpenDocument[]) {
    const hasOneTarget = ({ invoiceId, saleId, serviceRequestId }: Allocation) =>
      [invoiceId, saleId, serviceRequestId].filter(Boolean).length === 1;
    if (!allocations.every(hasOneTarget)) {
      throw new BadRequestException('청구서, 판매, AS 중 하나만 골라야 합니다');
    }
    if (allocations.reduce((sum, allocation) => sum + allocation.amount, 0) > amount) {
      throw new BadRequestException('청구서, 판매, AS에 쓴 금액이 입금액보다 많습니다');
    }
    const unpaid = new Map(documents.map((document) => [targetId(document), document.unpaidAmount]));
    if (allocations.some((allocation) => allocation.amount > (unpaid.get(targetId(allocation)) ?? 0))) {
      throw new ConflictException('남은 금액보다 많이 쓸 수 없습니다. 남은 금액을 다시 확인하세요');
    }
  }

  private async saveAllocations(
    tx: Prisma.TransactionClient,
    payment: { id: string; companyId: string; partnerId: string },
    allocations: Allocation[],
  ) {
    const { id: paymentId, companyId, partnerId } = payment;
    await tx.paymentAllocation.createMany({
      data: allocations.map(({ invoiceId, saleId, serviceRequestId, amount }) => ({
        invoiceId,
        saleId,
        serviceRequestId,
        amount,
        paymentId,
        companyId,
        partnerId,
      })),
    });
  }
}
