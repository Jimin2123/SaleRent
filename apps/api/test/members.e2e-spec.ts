import { randomInt, randomUUID } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { TokenService } from './../src/auth/token.service.js';
import { configureApp } from './../src/configs/app.config.js';
import type { MemberRole } from './../src/generated/prisma/enums.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { listenLocal } from './helpers/listen.js';

// 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

describe('직원 목록·변경 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokens: TokenService;
  const userIds: string[] = [];
  const companyIds: string[] = [];

  function call(method: 'get' | 'patch', path: string, token: string, companyId: string) {
    return request(app.getHttpServer() as App)
      [method](`/api/v1${path}`)
      .set('X-Forwarded-For', randomIp())
      .set('Authorization', `Bearer ${token}`)
      .set('X-Company-Id', companyId);
  }

  // 대표 가입으로 회사를 만들고 대표의 토큰·회사 id·멤버 id를 돌려준다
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
    return { token: (res.body as { accessToken: string }).accessToken, companyId: member.companyId, id: member.id };
  }

  // 회사에 직원을 DB로 직접 넣고 토큰과 멤버 id를 돌려준다
  async function newMember(companyId: string, role: MemberRole, name = '이직원') {
    const user = await prisma.user.create({ data: { name, email: `staff-${randomUUID()}@example.com` } });
    userIds.push(user.id);
    const member = await prisma.companyMember.create({ data: { companyId, userId: user.id, role } });
    return { token: (await tokens.issueTokens(user.id)).accessToken, id: member.id };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterAll(async () => {
    await prisma.companyMember.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  describe('목록', () => {
    it('직원도 볼 수 있고, 대표·매니저·직원 순이며 퇴사자는 따로 골라야 보인다', async () => {
      const { companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF', '최직원');
      await newMember(companyId, 'MANAGER', '박매니저');
      const left = await newMember(companyId, 'STAFF', '정퇴사');
      await prisma.companyMember.update({ where: { id: left.id }, data: { status: 'LEFT', leftAt: new Date() } });

      const res = await call('get', '/members', staff.token, companyId).expect(200);
      expect((res.body as { name: string }[]).map((m) => m.name)).toEqual(['김대표', '박매니저', '최직원']);
      expect(res.body[0]).toMatchObject({
        role: 'OWNER',
        status: 'ACTIVE',
        userId: expect.any(String),
        email: expect.stringContaining('@'),
      });

      const leftList = await call('get', '/members?status=LEFT', staff.token, companyId).expect(200);
      expect((leftList.body as { name: string }[]).map((m) => m.name)).toEqual(['정퇴사']);
    });

    it('다른 회사의 직원은 보거나 바꿀 수 없다', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const staff = await newMember(a.companyId, 'STAFF');

      const res = await call('get', '/members', b.token, b.companyId).expect(200);
      expect(res.body).toHaveLength(1);
      await call('patch', `/members/${staff.id}`, b.token, b.companyId).send({ role: 'MANAGER' }).expect(404);
    });
  });

  describe('변경', () => {
    it('대표는 역할을 바꾸고 정지·해제·퇴사 처리할 수 있다', async () => {
      const { token, companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');

      const promoted = await call('patch', `/members/${staff.id}`, token, companyId).send({ role: 'MANAGER' });
      expect(promoted.status).toBe(200);
      expect(promoted.body).toMatchObject({ role: 'MANAGER', status: 'ACTIVE' });

      await call('patch', `/members/${staff.id}`, token, companyId).send({ status: 'SUSPENDED' }).expect(200);
      await call('patch', `/members/${staff.id}`, token, companyId).send({ status: 'ACTIVE' }).expect(200);
      const left = await call('patch', `/members/${staff.id}`, token, companyId).send({ status: 'LEFT' }).expect(200);
      expect(left.body).toMatchObject({ status: 'LEFT', leftAt: expect.any(String) });

      // 퇴사한 직원은 다시 초대해야 한다
      await call('patch', `/members/${staff.id}`, token, companyId).send({ status: 'ACTIVE' }).expect(409);
    });

    it('정지하거나 퇴사하면 그 회사 데이터에 바로 접근할 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const suspended = await newMember(companyId, 'STAFF');
      const left = await newMember(companyId, 'STAFF');
      await call('get', '/members', suspended.token, companyId).expect(200);

      await call('patch', `/members/${suspended.id}`, token, companyId).send({ status: 'SUSPENDED' }).expect(200);
      await call('patch', `/members/${left.id}`, token, companyId).send({ status: 'LEFT' }).expect(200);
      await call('get', '/members', suspended.token, companyId).expect(403);
      await call('get', '/members', left.token, companyId).expect(403);
    });

    it('직원(STAFF)은 바꿀 수 없다', async () => {
      const { companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');
      const other = await newMember(companyId, 'STAFF');
      await call('patch', `/members/${other.id}`, staff.token, companyId).send({ role: 'MANAGER' }).expect(403);
    });

    it('매니저는 다른 매니저·직원은 바꾸지만 대표와 자기 자신은 못 바꾼다', async () => {
      const owner = await newCompany();
      const manager = await newMember(owner.companyId, 'MANAGER');
      const otherManager = await newMember(owner.companyId, 'MANAGER');
      const staff = await newMember(owner.companyId, 'STAFF');
      const patch = (id: string, body: object) =>
        call('patch', `/members/${id}`, manager.token, owner.companyId).send(body);

      await patch(staff.id, { status: 'SUSPENDED' }).expect(200);
      await patch(otherManager.id, { role: 'STAFF' }).expect(200);
      await patch(owner.id, { status: 'SUSPENDED' }).expect(403);
      await patch(manager.id, { role: 'STAFF' }).expect(403);
    });

    it('대표는 자기 자신을 바꿀 수 없고, 누구도 대표로 바꿀 수 없다', async () => {
      const { token, companyId, id } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');

      await call('patch', `/members/${id}`, token, companyId).send({ status: 'LEFT' }).expect(403);
      await call('patch', `/members/${staff.id}`, token, companyId).send({ role: 'OWNER' }).expect(400);
      expect(await prisma.companyMember.count({ where: { companyId, role: 'OWNER', status: 'ACTIVE' } })).toBe(1);
    });
  });
});
