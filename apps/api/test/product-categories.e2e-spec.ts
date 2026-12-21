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

// 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

describe('품목 분류 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokens: TokenService;
  const userIds: string[] = [];
  const companyIds: string[] = [];

  function call(method: 'get' | 'post' | 'patch', path: string, token: string, companyId: string) {
    return request(app.getHttpServer() as App)
      [method](`/api/v1${path}`)
      .set('X-Forwarded-For', randomIp())
      .set('Authorization', `Bearer ${token}`)
      .set('X-Company-Id', companyId);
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

  // 회사에 직원을 넣고 그 직원의 액세스 토큰을 돌려준다 (초대 과정 없이 DB에 직접 넣는다)
  async function newMember(companyId: string, role: MemberRole) {
    const user = await prisma.user.create({ data: { name: '이직원', email: `staff-${randomUUID()}@example.com` } });
    userIds.push(user.id);
    await prisma.companyMember.create({ data: { companyId, userId: user.id, role } });
    const { accessToken } = await tokens.issueTokens(user.id);
    return accessToken;
  }

  async function createCategory(token: string, companyId: string, body: Record<string, unknown>) {
    const res = await call('post', '/product-categories', token, companyId).send(body).expect(201);
    return res.body as { id: string } & Record<string, unknown>;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
  });

  afterAll(async () => {
    await prisma.productCategory.deleteMany({ where: { companyId: { in: companyIds }, parentId: { not: null } } });
    await prisma.productCategory.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('대분류 밑에 중분류를 만들고, 목록은 정렬 순서대로 묶어서 준다', async () => {
    const { token, companyId } = await newCompany();
    const supplies = await createCategory(token, companyId, { name: '소모품', sortOrder: 2 });
    const machines = await createCategory(token, companyId, { name: ' 복합기 ', sortOrder: 1 });
    await createCategory(token, companyId, { name: '컬러', parentId: machines.id, sortOrder: 2 });
    await createCategory(token, companyId, { name: '흑백', parentId: machines.id, sortOrder: 1 });

    const res = await call('get', '/product-categories', token, companyId).expect(200);
    const tree = res.body as { id: string; name: string; children: { name: string }[] }[];
    expect(tree.map((c) => c.name)).toEqual(['복합기', '소모품']);
    expect(tree[0].children.map((c) => c.name)).toEqual(['흑백', '컬러']);
    expect(tree[1]).toMatchObject({ id: supplies.id, children: [] });
  });

  it('중분류 밑에는 만들 수 없다 (400)', async () => {
    const { token, companyId } = await newCompany();
    const top = await createCategory(token, companyId, { name: '복합기' });
    const mid = await createCategory(token, companyId, { name: '컬러', parentId: top.id });
    await call('post', '/product-categories', token, companyId).send({ name: 'A3', parentId: mid.id }).expect(400);
  });

  it('이름·순서를 고치고 사용 중지할 수 있다', async () => {
    const { token, companyId } = await newCompany();
    const top = await createCategory(token, companyId, { name: '프린터' });
    const res = await call('patch', `/product-categories/${top.id}`, token, companyId)
      .send({ name: '레이저 프린터', sortOrder: 3, isActive: false })
      .expect(200);
    expect(res.body).toMatchObject({ name: '레이저 프린터', sortOrder: 3, isActive: false });
  });

  it('같은 상위 분류 안에서 이름이 겹치면 409, 다른 상위 분류면 괜찮다', async () => {
    const { token, companyId } = await newCompany();
    const machines = await createCategory(token, companyId, { name: '복합기' });
    const printers = await createCategory(token, companyId, { name: '프린터' });
    await call('post', '/product-categories', token, companyId).send({ name: '복합기' }).expect(409);
    await createCategory(token, companyId, { name: '컬러', parentId: machines.id });
    await createCategory(token, companyId, { name: '컬러', parentId: printers.id });
    await call('post', '/product-categories', token, companyId)
      .send({ name: '컬러', parentId: machines.id })
      .expect(409);
    await call('patch', `/product-categories/${printers.id}`, token, companyId).send({ name: '복합기' }).expect(409);
  });

  it('빈 이름은 400', async () => {
    const { token, companyId } = await newCompany();
    await call('post', '/product-categories', token, companyId).send({ name: '  ' }).expect(400);
  });

  it('직원은 목록만 보고, 만들거나 고치면 403', async () => {
    const { token, companyId } = await newCompany();
    const top = await createCategory(token, companyId, { name: '복합기' });
    const staff = await newMember(companyId, 'STAFF');
    await call('get', '/product-categories', staff, companyId).expect(200);
    await call('post', '/product-categories', staff, companyId).send({ name: '프린터' }).expect(403);
    await call('patch', `/product-categories/${top.id}`, staff, companyId).send({ name: '프린터' }).expect(403);
  });

  it('매니저는 만들 수 있다', async () => {
    const { companyId } = await newCompany();
    const manager = await newMember(companyId, 'MANAGER');
    await createCategory(manager, companyId, { name: '복합기' });
  });

  it('다른 회사 분류는 안 보이고, 고치거나 부모로 지정하면 404', async () => {
    const a = await newCompany();
    const b = await newCompany();
    const other = await createCategory(b.token, b.companyId, { name: '남의 분류' });

    const res = await call('get', '/product-categories', a.token, a.companyId).expect(200);
    expect(res.body).toEqual([]);
    await call('patch', `/product-categories/${other.id}`, a.token, a.companyId).send({ name: 'x' }).expect(404);
    await call('post', '/product-categories', a.token, a.companyId)
      .send({ name: '중분류', parentId: other.id })
      .expect(404);
  });
});
