import { randomInt, randomUUID } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configs/app.config.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { listenLocal } from './helpers/listen.js';

const PASSWORD = 'password1234';

// 응답의 Set-Cookie에서 리프레시 토큰 쿠키를 꺼낸다
function refreshCookie(res: { headers: Record<string, unknown> }) {
  const cookies = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  return cookies.find((c) => c.startsWith('refresh_token='));
}

// 요청에 보낼 쿠키 값 ("refresh_token=...")
function cookieValue(setCookie: string | undefined) {
  return setCookie!.split(';')[0];
}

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
    await listenLocal(app);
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
    // 리프레시 토큰은 본문이 아니라 httpOnly 쿠키로만 준다
    expect(res.body).toEqual({ accessToken: expect.any(String) });
    const cookie = refreshCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/Max-Age=604800/);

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

  it('정지된 사용자는 로그인할 수 없다 (403)', async () => {
    const suspended = await newOwner();
    await prisma.user.updateMany({ where: { email: suspended }, data: { status: 'SUSPENDED' } });
    await login(suspended).expect(403);
  });

  it('재직 중인 회사가 없어도 로그인은 되지만, 회사 데이터는 볼 수 없다', async () => {
    const email = await newOwner();
    const { companyId } = await prisma.companyMember.findFirstOrThrow({ where: { user: { email } } });
    await prisma.companyMember.updateMany({ where: { user: { email } }, data: { status: 'SUSPENDED' } });

    const res = await login(email).expect(200);
    const token = (res.body as { accessToken: string }).accessToken;
    const me = await http('get', '/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(me.body).toMatchObject({ memberships: [] });
    await request(app.getHttpServer() as App)
      .get('/api/v1/partners')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Company-Id', companyId)
      .expect(403);
  });

  it('액세스 토큰이 없거나 잘못되면 내 정보는 401', async () => {
    await http('get', '/me').expect(401);
    await http('get', '/me').set('Authorization', 'Bearer not-a-token').expect(401);
  });

  it('재발급하면 새 토큰을 주고, 쓴 리프레시 토큰은 다시 쓸 수 없다', async () => {
    const email = await newOwner();
    const first = cookieValue(refreshCookie(await login(email).expect(200)));

    const res = await http('post', '/refresh').set('Cookie', first).expect(200);
    expect(res.body).toEqual({ accessToken: expect.any(String) });
    const second = cookieValue(refreshCookie(res));
    expect(second).not.toBe(first);
    await http('get', '/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);

    await http('post', '/refresh').set('Cookie', first).expect(401);
    await http('post', '/refresh').expect(401);
  });

  it('로그아웃한 리프레시 토큰으로는 재발급할 수 없다', async () => {
    const email = await newOwner();
    const cookie = cookieValue(refreshCookie(await login(email).expect(200)));

    const res = await http('post', '/logout').set('Cookie', cookie).expect(204);
    // 브라우저의 쿠키도 지운다
    expect(refreshCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    await http('post', '/refresh').set('Cookie', cookie).expect(401);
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
