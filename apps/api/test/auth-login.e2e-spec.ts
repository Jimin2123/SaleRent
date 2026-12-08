import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomInt, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { configureApp } from './../src/configs/app.config.js';

const PASSWORD = 'password1234';

// 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

describe('로그인·토큰·내 정보 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const emails: string[] = [];

  function http(method: 'get' | 'post', path: string, ip = randomIp()) {
    return request(app.getHttpServer() as App)
      [method](`/api/v1/auth${path}`)
      .set('X-Forwarded-For', ip);
  }

  // 대표 가입 후 이메일을 돌려준다
  async function newOwner() {
    const email = `owner-${randomUUID()}@example.com`;
    emails.push(email);
    await http('post', '/signup')
      .send({
        email,
        password: PASSWORD,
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
    return email;
  }

  function login(email: string, password = PASSWORD) {
    return http('post', '/login').send({ email, password });
  }

  beforeAll(async () => {
    process.env.TRUST_PROXY = 'loopback';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const userIds = users.map((u) => u.id);
    const members = await prisma.companyMember.findMany({
      where: { userId: { in: userIds } },
      select: { companyId: true },
    });
    await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.company.deleteMany({ where: { id: { in: members.map((m) => m.companyId) } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
    delete process.env.TRUST_PROXY;
  });

  it('로그인하면 토큰을 받고, 액세스 토큰으로 내 정보(회사·역할)를 본다', async () => {
    const email = await newOwner();
    const res = await login(email.toUpperCase()).expect(200);
    expect(res.body).toEqual({ accessToken: expect.any(String), refreshToken: expect.any(String) });

    const me = await http('get', '/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(me.body).toEqual({
      id: expect.any(String),
      name: '김대표',
      email,
      memberships: [{ company: { id: expect.any(String), name: '테스트렌탈' }, role: 'OWNER' }],
    });
  });

  it('비밀번호가 틀리거나 없는 이메일이면 같은 401', async () => {
    const email = await newOwner();
    const wrong = await login(email, 'wrong-password').expect(401);
    const unknown = await login(`nobody-${randomUUID()}@example.com`).expect(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('정지된 사용자와 활성 소속이 없는 사용자는 로그인할 수 없다 (403)', async () => {
    const suspended = await newOwner();
    await prisma.user.updateMany({ where: { email: suspended }, data: { status: 'SUSPENDED' } });
    await login(suspended).expect(403);

    const noMembership = await newOwner();
    await prisma.companyMember.updateMany({
      where: { user: { email: noMembership } },
      data: { status: 'SUSPENDED' },
    });
    await login(noMembership).expect(403);
  });

  it('액세스 토큰이 없거나 잘못되면 내 정보는 401', async () => {
    await http('get', '/me').expect(401);
    await http('get', '/me').set('Authorization', 'Bearer not-a-token').expect(401);
  });

  it('재발급하면 새 토큰을 주고, 쓴 리프레시 토큰은 다시 쓸 수 없다', async () => {
    const email = await newOwner();
    const { refreshToken } = (await login(email).expect(200)).body;

    const res = await http('post', '/refresh').send({ refreshToken }).expect(200);
    expect(res.body).toEqual({ accessToken: expect.any(String), refreshToken: expect.any(String) });
    expect(res.body.refreshToken).not.toBe(refreshToken);
    await http('get', '/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);

    await http('post', '/refresh').send({ refreshToken }).expect(401);
  });

  it('로그아웃한 리프레시 토큰으로는 재발급할 수 없다', async () => {
    const email = await newOwner();
    const { refreshToken } = (await login(email).expect(200)).body;

    await http('post', '/logout').send({ refreshToken }).expect(204);
    await http('post', '/refresh').send({ refreshToken }).expect(401);
  });

  it('같은 IP는 10분에 10회까지만 로그인을 시도할 수 있다 (429)', async () => {
    const ip = randomIp();
    // 검증 실패 요청도 횟수에 들어간다
    for (let i = 0; i < 10; i++) {
      await http('post', '/login', ip).send({}).expect(400);
    }
    await http('post', '/login', ip).send({}).expect(429);
    await http('post', '/login').send({}).expect(400);
  });
});
