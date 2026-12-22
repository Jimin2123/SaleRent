import { randomInt, randomUUID } from 'node:crypto';

import { Controller, Get, UseGuards } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { TokenService } from './../src/auth/token.service.js';
import { configureApp } from './../src/configs/app.config.js';
import { CurrentMember } from './../src/decorators/current-member.decorator.js';
import { Roles } from './../src/decorators/roles.decorator.js';
import type { MemberRole } from './../src/generated/prisma/enums.js';
import { CompanyGuard } from './../src/guards/company.guard.js';
import type { AuthMember } from './../src/interfaces/auth.interface.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { listenLocal } from './helpers/listen.js';

// 가드만 확인하는 테스트용 경로. 회사 데이터 API가 생기면 같은 방식으로 붙인다
@UseGuards(CompanyGuard)
@Controller('company-guard-test')
class CompanyGuardTestController {
  @Get('member')
  member(@CurrentMember() member: AuthMember): AuthMember {
    return member;
  }

  @Roles('MANAGER')
  @Get('manager')
  manager(@CurrentMember() member: AuthMember): AuthMember {
    return member;
  }
}

// 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

describe('인증 기본 적용·회사 범위·역할 가드 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokens: TokenService;
  const userIds: string[] = [];
  const companyIds: string[] = [];

  function get(path: string, token?: string, companyId?: string) {
    const req = request(app.getHttpServer() as App)
      .get(`/api/v1${path}`)
      .set('X-Forwarded-For', randomIp());
    if (token) req.set('Authorization', `Bearer ${token}`);
    if (companyId) req.set('X-Company-Id', companyId);
    return req;
  }

  // 대표 가입으로 회사를 만들고 대표의 액세스 토큰과 회사 id를 돌려준다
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
      select: { userId: true, companyId: true },
    });
    userIds.push(member.userId);
    companyIds.push(member.companyId);
    return { token: (res.body as { accessToken: string }).accessToken, companyId: member.companyId };
  }

  // 회사에 직원을 넣고 그 직원의 액세스 토큰을 돌려준다 (초대 API가 아직 없어 DB에 직접 넣는다)
  async function newMember(companyId: string, role: MemberRole) {
    const user = await prisma.user.create({ data: { name: '이직원', email: `staff-${randomUUID()}@example.com` } });
    userIds.push(user.id);
    const member = await prisma.companyMember.create({ data: { companyId, userId: user.id, role } });
    const { accessToken } = await tokens.issueTokens(user.id);
    return { token: accessToken, memberId: member.id };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [CompanyGuardTestController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterAll(async () => {
    await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  describe('인증 기본 적용', () => {
    it('토큰 없이 보호 경로를 부르면 401', async () => {
      await get('/company-guard-test/member').expect(401);
      await get('/auth/me').expect(401);
    });

    it('잘못된 토큰은 401', async () => {
      await get('/auth/me', 'not-a-jwt').expect(401);
    });

    it('@Public() 경로는 토큰 없이 부를 수 있다', async () => {
      await get('/').expect(200);
    });
  });

  describe('회사 범위', () => {
    it('자기 회사 멤버는 통과하고 req.member를 받는다', async () => {
      const { token, companyId } = await newCompany();
      const res = await get('/company-guard-test/member', token, companyId).expect(200);
      expect(res.body).toMatchObject({ companyId, role: 'OWNER' });
    });

    it('X-Company-Id가 없거나 UUID가 아니면 400', async () => {
      const { token } = await newCompany();
      await get('/company-guard-test/member', token).expect(400);
      await get('/company-guard-test/member', token, 'abc').expect(400);
    });

    it('다른 회사와 없는 회사는 똑같이 403', async () => {
      const a = await newCompany();
      const b = await newCompany();
      await get('/company-guard-test/member', a.token, b.companyId).expect(403);
      await get('/company-guard-test/member', a.token, randomUUID()).expect(403);
    });

    it('정지된 멤버는 403', async () => {
      const { companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');
      await get('/company-guard-test/member', staff.token, companyId).expect(200);
      await prisma.companyMember.update({ where: { id: staff.memberId }, data: { status: 'SUSPENDED' } });
      await get('/company-guard-test/member', staff.token, companyId).expect(403);
    });

    it('정지된 회사는 403', async () => {
      const { token, companyId } = await newCompany();
      await prisma.company.update({ where: { id: companyId }, data: { status: 'SUSPENDED' } });
      await get('/company-guard-test/member', token, companyId).expect(403);
    });

    it('정지된 사용자는 403', async () => {
      const { companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');
      await prisma.user.updateMany({
        where: { memberships: { some: { id: staff.memberId } } },
        data: { status: 'SUSPENDED' },
      });
      await get('/company-guard-test/member', staff.token, companyId).expect(403);
    });
  });

  describe('역할 가드', () => {
    it('최소 역할보다 낮으면 403, 같거나 높으면 통과', async () => {
      const owner = await newCompany();
      const manager = await newMember(owner.companyId, 'MANAGER');
      const staff = await newMember(owner.companyId, 'STAFF');
      await get('/company-guard-test/manager', staff.token, owner.companyId).expect(403);
      await get('/company-guard-test/manager', manager.token, owner.companyId).expect(200);
      await get('/company-guard-test/manager', owner.token, owner.companyId).expect(200);
    });

    it('역할이 바뀌면 토큰을 다시 받지 않아도 바로 반영된다', async () => {
      const { companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');
      await get('/company-guard-test/manager', staff.token, companyId).expect(403);
      await prisma.companyMember.update({ where: { id: staff.memberId }, data: { role: 'MANAGER' } });
      await get('/company-guard-test/manager', staff.token, companyId).expect(200);
    });
  });
});
