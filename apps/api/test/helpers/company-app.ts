import { randomInt, randomUUID } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../../src/app.module.js';
import { TokenService } from './../../src/auth/token.service.js';
import { configureApp } from './../../src/configs/app.config.js';
import type { MemberRole } from './../../src/generated/prisma/enums.js';
import { PrismaService } from './../../src/prisma/prisma.service.js';
import { listenLocal } from './listen.js';

// 회사 데이터 API e2e용 앱. 회사·직원을 만들고, 끝나면 만든 것을 모두 지운다
export async function createCompanyApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await listenLocal(app);
  const prisma = app.get(PrismaService);
  const tokens = app.get(TokenService);
  const userIds: string[] = [];
  const companyIds: string[] = [];

  // 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
  const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

  function call(method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, token: string, companyId: string) {
    return request(app.getHttpServer() as App)
      [method](`/api/v1${path}`)
      .set('X-Forwarded-For', randomIp())
      .set('Authorization', `Bearer ${token}`)
      .set('X-Company-Id', companyId);
  }

  // 대표 가입으로 회사를 만들고 대표의 액세스 토큰, 회사 id, 멤버 id를 돌려준다
  async function newCompany() {
    const email = `owner-${randomUUID()}@example.com`;
    const res = await request(app.getHttpServer() as App)
      .post('/api/v1/auth/signup')
      .set('X-Forwarded-For', randomIp())
      .send({
        email,
        password: 'password1234',
        name: '김대표',
        company: {
          name: '테스트렌탈',
          companyType: 'INDIVIDUAL',
          businessRegistrationNo: '1234567890',
          representativeName: '김대표',
          zonecode: '06236',
          address: '서울 강남구 테헤란로 1',
        },
      })
      .expect(201);
    const member = await prisma.companyMember.findFirstOrThrow({
      where: { user: { email } },
      select: { id: true, userId: true, companyId: true },
    });
    userIds.push(member.userId);
    companyIds.push(member.companyId);
    return {
      token: (res.body as { accessToken: string }).accessToken,
      companyId: member.companyId,
      memberId: member.id,
    };
  }

  // 회사에 직원을 넣고 그 직원의 액세스 토큰을 돌려준다 (초대 과정 없이 DB에 직접 넣는다)
  async function newMember(companyId: string, role: MemberRole) {
    const user = await prisma.user.create({ data: { name: '이직원', email: `staff-${randomUUID()}@example.com` } });
    userIds.push(user.id);
    await prisma.companyMember.create({ data: { companyId, userId: user.id, role } });
    const { accessToken } = await tokens.issueTokens(user.id);
    return accessToken;
  }

  // 참조 순서대로 지운다 (점검 → AS → 입금 → 청구서·검침 → 계약 → 판매 → 이력 → 실물 → 품목 → 분류 → 회사)
  async function close() {
    const where = { companyId: { in: companyIds } };
    await prisma.inspection.deleteMany({ where });
    await prisma.paymentAllocation.deleteMany({ where });
    await prisma.serviceVisitPart.deleteMany({ where });
    await prisma.serviceVisit.deleteMany({ where });
    await prisma.serviceRequest.deleteMany({ where });
    await prisma.payment.deleteMany({ where });
    await prisma.rentalInvoice.deleteMany({ where });
    await prisma.rentalMeterReading.deleteMany({ where });
    // 교체로 들어온 줄은 앞 장비의 줄을, 재계약은 이전 계약을 가리키므로 먼저 연결을 끊는다
    await prisma.rentalContractItem.updateMany({ where, data: { replacesId: null } });
    await prisma.rentalContractItem.deleteMany({ where });
    await prisma.rentalContract.updateMany({ where, data: { renewedFromId: null } });
    await prisma.rentalContract.deleteMany({ where });
    await prisma.saleItem.deleteMany({ where });
    await prisma.sale.deleteMany({ where });
    await prisma.stockMovement.deleteMany({ where });
    await prisma.inventoryStock.deleteMany({ where });
    await prisma.assetStatusHistory.deleteMany({ where: { ...where, revertsId: { not: null } } });
    await prisma.assetStatusHistory.deleteMany({ where });
    await prisma.asset.deleteMany({ where });
    await prisma.product.deleteMany({ where });
    await prisma.productCategory.deleteMany({ where: { ...where, parentId: { not: null } } });
    await prisma.productCategory.deleteMany({ where });
    await prisma.partnerSite.deleteMany({ where });
    await prisma.partner.deleteMany({ where });
    await prisma.companyBankAccount.deleteMany({ where });
    await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  }

  return { prisma, call, newCompany, newMember, close };
}

export type CompanyApp = Awaited<ReturnType<typeof createCompanyApp>>;
