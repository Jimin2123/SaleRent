import { Injectable, NotFoundException } from '@nestjs/common';

import type {
  ReceivableDetail,
  ReceivableList,
  UnpaidInvoice,
  UnpaidSale,
} from '../interfaces/receivable.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayInKorea } from '../utils/date.util.js';
import { groupBy } from '../utils/rental-invoice.util.js';
import { ListReceivablesDto } from './dto/list-receivables.dto.js';

// 거래처별 미수. 확정한 청구서와 판매에서 받은 돈을 뺀 값이라 따로 저장하지 않는다
@Injectable()
export class ReceivablesService {
  constructor(private readonly prisma: PrismaService) {}

  // 결제 기한이 오래된 거래처부터
  async list(companyId: string, query: ListReceivablesDto): Promise<ReceivableList> {
    const partners = await this.prisma.partner.findMany({
      where: { companyId, ...(query.q && { name: { contains: query.q, mode: 'insensitive' as const } }) },
      select: { id: true, name: true },
    });
    const partnerIds = partners.map((partner) => partner.id);
    const [invoices, sales, unused] = await Promise.all([
      this.unpaidInvoices(companyId, partnerIds),
      this.unpaidSales(companyId, partnerIds),
      this.unusedAmounts(companyId, partnerIds),
    ]);
    const names = new Map(partners.map((partner) => [partner.id, partner.name]));
    const documents = [...invoices, ...sales];
    const all = groupBy(documents, (document) => document.partnerId)
      .map((group) => ({
        partner: { id: group[0].partnerId, name: names.get(group[0].partnerId)! },
        invoiceCount: group.filter((document) => 'month' in document).length,
        saleCount: group.filter((document) => 'saleNo' in document).length,
        oldestDueDate: new Date(Math.min(...group.map((document) => document.dueDate.getTime()))),
        unusedAmount: unused.get(group[0].partnerId) ?? 0,
        ...this.sumAmounts(group),
      }))
      .sort(
        (a, b) =>
          a.oldestDueDate.getTime() - b.oldestDueDate.getTime() ||
          a.partner.name.localeCompare(b.partner.name, 'ko') ||
          a.partner.id.localeCompare(b.partner.id),
      );
    const filtered = all.filter((item) => query.status !== 'OVERDUE' || item.overdueAmount > 0);
    const start = (query.page - 1) * query.size;
    return {
      items: filtered.slice(start, start + query.size),
      total: filtered.length,
      page: query.page,
      size: query.size,
      ...this.sumAmounts(documents),
    };
  }

  // 받을 돈이 없어도 거래처가 있으면 빈 목록을 돌려준다 (먼저 받은 돈을 기록할 수 있다)
  async get(companyId: string, partnerId: string): Promise<ReceivableDetail> {
    const partner = await this.prisma.partner.findFirst({
      where: { id: partnerId, companyId },
      select: { id: true, name: true },
    });
    if (!partner) throw new NotFoundException('거래처를 찾을 수 없습니다');
    const [invoices, sales, unused] = await Promise.all([
      this.unpaidInvoices(companyId, [partnerId]),
      this.unpaidSales(companyId, [partnerId]),
      this.unusedAmounts(companyId, [partnerId]),
    ]);
    return {
      partner,
      unusedAmount: unused.get(partnerId) ?? 0,
      ...this.sumAmounts([...invoices, ...sales]),
      invoices: invoices.map(({ partnerId: _partnerId, ...invoice }) => invoice),
      sales: sales.map(({ partnerId: _partnerId, ...sale }) => sale),
    };
  }

  private sumAmounts(documents: (UnpaidInvoice | UnpaidSale)[]) {
    const sum = (list: (UnpaidInvoice | UnpaidSale)[]) =>
      list.reduce((total, document) => total + document.unpaidAmount, 0);
    return { unpaidAmount: sum(documents), overdueAmount: sum(documents.filter((document) => document.isOverdue)) };
  }

  // 청구한 달이 오래된 순. 받은 합계와 비교해야 해서 raw SQL로 거른다
  private async unpaidInvoices(
    companyId: string,
    partnerIds: string[],
  ): Promise<(UnpaidInvoice & { partnerId: string })[]> {
    return this.prisma.$queryRaw`
      SELECT i.id, i.partner_id AS "partnerId", i.month, i.due_date AS "dueDate", i.total_amount AS "totalAmount",
        COALESCE(SUM(a.amount), 0)::int AS "paidAmount",
        (i.total_amount - COALESCE(SUM(a.amount), 0))::int AS "unpaidAmount",
        i.due_date < ${todayInKorea()}::date AS "isOverdue"
      FROM rental_invoices i
      LEFT JOIN payment_allocations a ON a.invoice_id = i.id
      WHERE i.company_id = ${companyId}::uuid AND i.partner_id = ANY(${partnerIds}::uuid[])
      GROUP BY i.id
      HAVING i.total_amount > COALESCE(SUM(a.amount), 0)
      ORDER BY i.month, i.id`;
  }

  // 등록한 순
  private async unpaidSales(companyId: string, partnerIds: string[]): Promise<(UnpaidSale & { partnerId: string })[]> {
    return this.prisma.$queryRaw`
      SELECT s.id, s.partner_id AS "partnerId", s.sale_no AS "saleNo", s.sold_on AS "soldOn", s.due_date AS "dueDate",
        s.total_amount AS "totalAmount",
        COALESCE(SUM(a.amount), 0)::int AS "paidAmount",
        (s.total_amount - COALESCE(SUM(a.amount), 0))::int AS "unpaidAmount",
        s.due_date < ${todayInKorea()}::date AS "isOverdue"
      FROM sales s
      LEFT JOIN payment_allocations a ON a.sale_id = s.id
      WHERE s.company_id = ${companyId}::uuid AND s.partner_id = ANY(${partnerIds}::uuid[]) AND s.status <> 'CANCELED'
      GROUP BY s.id
      HAVING s.total_amount > COALESCE(SUM(a.amount), 0)
      ORDER BY s.sale_no`;
  }

  // 거래처마다 받았지만 청구서나 판매에 쓰지 않은 돈
  private async unusedAmounts(companyId: string, partnerIds: string[]): Promise<Map<string, number>> {
    const where = { companyId, partnerId: { in: partnerIds } };
    const [received, used] = await Promise.all([
      this.prisma.payment.groupBy({
        by: ['partnerId'],
        where: { ...where, canceledAt: null },
        _sum: { amount: true },
      }),
      this.prisma.paymentAllocation.groupBy({ by: ['partnerId'], where, _sum: { amount: true } }),
    ]);
    const usedBy = new Map(used.map((row) => [row.partnerId, row._sum.amount ?? 0]));
    return new Map(received.map((row) => [row.partnerId, (row._sum.amount ?? 0) - (usedBy.get(row.partnerId) ?? 0)]));
  }
}
