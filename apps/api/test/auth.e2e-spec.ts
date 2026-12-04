import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getOptionsToken } from '@nestjs/throttler';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import type { CompanyStatus, MemberStatus, UserStatus } from '../src/generated/prisma/enums.js';

// 실제 DB(DATABASE_URL)에 테스트 데이터를 만들고 끝나면 지운다
const PASSWORD = 'password1234';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `${name}-${run}@test.salerent.dev`;

// 로그인 요청 제한은 테스트마다 따로 정한다 (.env 값은 모듈을 불러올 때 고정됨)
async function createApp(loginLimitPerMin = 1000) {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getOptionsToken())
    .useValue([{ name: 'login', ttl: 60_000, limit: loginLimitPerMin }])
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

function refreshCookieOf(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('refresh_token='));
  if (!cookie) throw new Error('refresh_token 쿠키 없음');
  return cookie;
}
const cookieValue = (setCookie: string) => setCookie.split(';')[0];

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let passwordHash: string;
  const userIds: string[] = [];
  const companyIds: string[] = [];

  async function createCompany(name: string, status: CompanyStatus = 'ACTIVE') {
    const company = await prisma.company.create({
      data: {
        name: `${name}-${run}`,
        companyType: 'INDIVIDUAL',
        businessRegistrationNo: '1234567890',
        representativeName: '대표',
        zonecode: '12345',
        address: '서울시',
        status,
      },
    });
    companyIds.push(company.id);
    return company;
  }

  async function createUser(
    name: string,
    opts: {
      status?: UserStatus;
      memberships?: { companyId: string; role?: 'OWNER' | 'MANAGER' | 'STAFF'; status?: MemberStatus }[];
    } = {},
  ) {
    const status = opts.status ?? 'ACTIVE';
    const user = await prisma.user.create({
      data: {
        name,
        status,
        withdrawnAt: status === 'WITHDRAWN' ? new Date() : null,
        accounts: { create: { provider: 'LOCAL', providerUserId: email(name), passwordHash } },
      },
    });
    userIds.push(user.id);
    for (const m of opts.memberships ?? []) {
      const memberStatus = m.status ?? 'ACTIVE';
      await prisma.companyMember.create({
        data: {
          userId: user.id,
          companyId: m.companyId,
          role: m.role ?? 'OWNER',
          status: memberStatus,
          leftAt: memberStatus === 'LEFT' ? new Date() : null,
        },
      });
    }
    return user;
  }

  const login = (name: string, password = PASSWORD) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: email(name), password });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
    passwordHash = await hash(PASSWORD);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.loginHistory.deleteMany({ where: { attemptedEmail: { endsWith: `-${run}@test.salerent.dev` } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app?.close();
  });

  describe('POST /auth/login', () => {
    it('소속 1개: 로그인 성공, 사업자 자동 선택, Refresh Token은 HttpOnly 쿠키', async () => {
      const company = await createCompany('one');
      const user = await createUser('single', { memberships: [{ companyId: company.id }] });

      const res = await login('single').set('User-Agent', 'vitest').expect(200);

      expect(res.body.user).toEqual({ id: user.id, name: 'single', email: email('single') });
      expect(res.body.selectedCompany).toEqual({ id: company.id, name: company.name, role: 'OWNER' });
      expect(res.body.companies).toHaveLength(1);
      expect(res.body.expiresIn).toBe(900);
      expect(res.body).not.toHaveProperty('refreshToken');

      const payload = jwt.decode<{ sub: string; cid: string; role: string; exp: number; iat: number }>(
        res.body.accessToken,
      );
      expect(payload).toMatchObject({ sub: user.id, cid: company.id, role: 'OWNER' });
      expect(payload.exp - payload.iat).toBe(900);

      const cookie = refreshCookieOf(res);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/Secure/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\/auth/i);

      const account = await prisma.account.findFirstOrThrow({ where: { userId: user.id } });
      expect(account.lastLoginAt).not.toBeNull();

      // Refresh Token은 해시로만 저장
      const stored = await prisma.refreshToken.findFirstOrThrow({ where: { userId: user.id } });
      expect(stored.tokenHash).toHaveLength(64);
      expect(cookieValue(cookie)).not.toContain(stored.tokenHash);
      expect(stored.companyId).toBe(company.id);

      const history = await prisma.loginHistory.findFirstOrThrow({ where: { userId: user.id } });
      expect(history).toMatchObject({ success: true, failReason: null, userAgent: 'vitest' });
    });

    it('이메일 대소문자를 구분하지 않는다', async () => {
      await createUser('upper');
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: email('upper').toUpperCase(), password: PASSWORD })
        .expect(200);
    });

    it('없는 이메일, 틀린 비밀번호, 탈퇴 계정은 같은 응답', async () => {
      await createUser('wrongpw');
      await createUser('withdrawn', { status: 'WITHDRAWN' });

      const unknown = await login('nobody').expect(401);
      const wrong = await login('wrongpw', 'wrong-password').expect(401);
      const withdrawn = await login('withdrawn').expect(401);

      expect(unknown.body).toEqual(wrong.body);
      expect(withdrawn.body).toEqual(wrong.body);
      expect(wrong.body).toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: '이메일 또는 비밀번호가 올바르지 않습니다',
      });

      const reasons = await prisma.loginHistory.findMany({
        where: { attemptedEmail: { in: [email('nobody'), email('wrongpw'), email('withdrawn')] } },
        select: { failReason: true, success: true },
      });
      expect(reasons.map((r) => r.failReason).sort()).toEqual(['UNKNOWN_EMAIL', 'USER_WITHDRAWN', 'WRONG_PASSWORD']);
    });

    it('정지 계정은 비밀번호가 맞을 때만 정지 안내', async () => {
      await createUser('suspended', { status: 'SUSPENDED' });
      await login('suspended', 'wrong-password').expect(401);
      const res = await login('suspended').expect(403);
      expect(res.body.code).toBe('USER_SUSPENDED');
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('5회 연속 실패하면 15분 잠금, 잠금 중에는 맞는 비밀번호도 거부', async () => {
      const user = await createUser('locked');
      for (let i = 0; i < 5; i++) await login('locked', 'wrong-password').expect(401);

      const account = await prisma.account.findFirstOrThrow({ where: { userId: user.id } });
      expect(account.failedLoginCount).toBe(0);
      const lockMs = account.lockedUntil!.getTime() - Date.now();
      expect(lockMs).toBeGreaterThan(14 * 60 * 1000);
      expect(lockMs).toBeLessThanOrEqual(15 * 60 * 1000);

      const res = await login('locked').expect(423);
      expect(res.body.code).toBe('ACCOUNT_LOCKED');

      // 잠금이 풀리면 다시 로그인 가능
      await prisma.account.update({ where: { id: account.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
      await login('locked').expect(200);
    });

    it('실패 후 성공하면 실패 횟수를 초기화한다', async () => {
      const user = await createUser('reset');
      for (let i = 0; i < 4; i++) await login('reset', 'wrong-password').expect(401);
      await login('reset').expect(200);
      await login('reset', 'wrong-password').expect(401);
      const account = await prisma.account.findFirstOrThrow({ where: { userId: user.id } });
      expect(account.failedLoginCount).toBe(1);
      expect(account.lockedUntil).toBeNull();
    });

    it('소속 0개: 로그인은 성공, 선택 사업자 없음', async () => {
      await createUser('nocompany');
      const res = await login('nocompany').expect(200);
      expect(res.body.companies).toEqual([]);
      expect(res.body.selectedCompany).toBeNull();
      expect(jwt.decode(res.body.accessToken)).not.toHaveProperty('cid');
    });

    it('입력 검증: 이메일 형식이 아니면 400', async () => {
      await request(app.getHttpServer()).post('/auth/login').send({ email: 'not-email', password: 'x' }).expect(400);
    });
  });

  describe('사업자 선택 (POST /auth/select-company)', () => {
    it('소속 2개 이상이면 선택 전까지 사업자 없음, 선택 후 새 토큰', async () => {
      const a = await createCompany('multi-a');
      const b = await createCompany('multi-b');
      const suspended = await createCompany('multi-suspended', 'SUSPENDED');
      const left = await createCompany('multi-left');
      const outsider = await createCompany('outsider');
      const user = await createUser('multi', {
        memberships: [
          { companyId: a.id, role: 'OWNER' },
          { companyId: b.id, role: 'STAFF' },
          { companyId: suspended.id, role: 'OWNER' },
          { companyId: left.id, role: 'STAFF', status: 'LEFT' },
        ],
      });

      const res = await login('multi').expect(200);
      expect(res.body.selectedCompany).toBeNull();
      // 정지된 사업자, 퇴사한 사업자는 목록에서 제외
      expect(res.body.companies.map((c: { id: string }) => c.id).sort()).toEqual([a.id, b.id].sort());

      const token = res.body.accessToken as string;
      const cookie = cookieValue(refreshCookieOf(res));

      const selected = await request(app.getHttpServer())
        .post('/auth/select-company')
        .set('Authorization', `Bearer ${token}`)
        .set('Cookie', cookie)
        .send({ companyId: b.id })
        .expect(200);
      expect(selected.body.selectedCompany).toEqual({ id: b.id, name: b.name, role: 'STAFF' });
      expect(jwt.decode(selected.body.accessToken)).toMatchObject({ sub: user.id, cid: b.id, role: 'STAFF' });

      // 재발급 때도 선택한 사업자 유지
      const nextCookie = cookieValue(refreshCookieOf(selected));
      const refreshed = await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', nextCookie).expect(200);
      expect(refreshed.body.selectedCompany.id).toBe(b.id);

      // 전환 (FR-04)
      const switched = await request(app.getHttpServer())
        .post('/auth/select-company')
        .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
        .set('Cookie', cookieValue(refreshCookieOf(refreshed)))
        .send({ companyId: a.id })
        .expect(200);
      expect(switched.body.selectedCompany.role).toBe('OWNER');

      for (const companyId of [suspended.id, left.id, outsider.id]) {
        const denied = await request(app.getHttpServer())
          .post('/auth/select-company')
          .set('Authorization', `Bearer ${switched.body.accessToken}`)
          .set('Cookie', cookieValue(refreshCookieOf(switched)))
          .send({ companyId })
          .expect(403);
        expect(denied.body.code).toBe('COMPANY_NOT_AVAILABLE');
      }
    });

    it('Access Token 없으면 401', async () => {
      await request(app.getHttpServer()).post('/auth/select-company').send({ companyId: randomUUID() }).expect(401);
    });

    it('다른 사용자의 Refresh Token으로는 선택할 수 없다', async () => {
      const c = await createCompany('cross');
      await createUser('cross-a', { memberships: [{ companyId: c.id }] });
      await createUser('cross-b');
      const a = await login('cross-a').expect(200);
      const b = await login('cross-b').expect(200);
      await request(app.getHttpServer())
        .post('/auth/select-company')
        .set('Authorization', `Bearer ${a.body.accessToken}`)
        .set('Cookie', cookieValue(refreshCookieOf(b)))
        .send({ companyId: c.id })
        .expect(401);
    });
  });

  describe('POST /auth/refresh', () => {
    it('Refresh Token을 교체하고, 이전 토큰이 다시 쓰이면 모든 토큰을 폐기한다', async () => {
      const user = await createUser('rotate');
      const first = await login('rotate').expect(200);
      const oldCookie = cookieValue(refreshCookieOf(first));

      const second = await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', oldCookie).expect(200);
      const newCookie = cookieValue(refreshCookieOf(second));
      expect(newCookie).not.toBe(oldCookie);
      expect(second.body.accessToken).toEqual(expect.any(String));

      // 이전 토큰 재사용 → 거부 + 쿠키 삭제
      const reused = await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', oldCookie).expect(401);
      expect(reused.body.code).toBe('INVALID_REFRESH_TOKEN');
      expect(refreshCookieOf(reused)).toMatch(/Expires=Thu, 01 Jan 1970/);

      // 새 토큰도 함께 폐기됨
      await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', newCookie).expect(401);
      const active = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
      expect(active).toBe(0);
    });

    it('쿠키가 없거나 모르는 값이면 401', async () => {
      await request(app.getHttpServer()).post('/auth/refresh').expect(401);
      await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', 'refresh_token=garbage').expect(401);
    });

    it('만료된 토큰은 거부', async () => {
      const user = await createUser('expired');
      const res = await login('expired').expect(200);
      await prisma.refreshToken.updateMany({
        where: { userId: user.id },
        data: { createdAt: new Date(Date.now() - 20_000), expiresAt: new Date(Date.now() - 10_000) },
      });
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', cookieValue(refreshCookieOf(res)))
        .expect(401);
    });

    it('로그인 후 정지된 사용자는 재발급하지 않는다', async () => {
      const user = await createUser('later-suspended');
      const res = await login('later-suspended').expect(200);
      await prisma.user.update({ where: { id: user.id }, data: { status: 'SUSPENDED' } });
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', cookieValue(refreshCookieOf(res)))
        .expect(401);
    });

    it('동시에 같은 토큰으로 요청하면 하나만 성공한다', async () => {
      await createUser('race');
      const res = await login('race').expect(200);
      const cookie = cookieValue(refreshCookieOf(res));
      const results = await Promise.all(
        [0, 1].map(() => request(app.getHttpServer()).post('/auth/refresh').set('Cookie', cookie)),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    });
  });

  describe('POST /auth/logout', () => {
    it('Refresh Token을 폐기하고 쿠키를 지운다', async () => {
      await createUser('logout');
      const res = await login('logout').expect(200);
      const cookie = cookieValue(refreshCookieOf(res));

      const out = await request(app.getHttpServer()).post('/auth/logout').set('Cookie', cookie).expect(204);
      expect(refreshCookieOf(out)).toMatch(/Expires=Thu, 01 Jan 1970/);

      await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', cookie).expect(401);
    });

    it('쿠키 없이도 204', async () => {
      await request(app.getHttpServer()).post('/auth/logout').expect(204);
    });
  });

  describe('GET /auth/me', () => {
    it('Access Token으로 사용자와 선택 사업자를 돌려준다', async () => {
      const c = await createCompany('me');
      const user = await createUser('me', { memberships: [{ companyId: c.id, role: 'MANAGER' }] });
      const res = await login('me').expect(200);
      const me = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${res.body.accessToken}`)
        .expect(200);
      expect(me.body).toEqual({
        user: { id: user.id, name: 'me', email: email('me') },
        companies: [{ id: c.id, name: c.name, role: 'MANAGER' }],
        selectedCompany: { id: c.id, name: c.name, role: 'MANAGER' },
      });
    });

    it('잘못된 토큰이면 401', async () => {
      await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Bearer abc.def.ghi').expect(401);
      const forged = await new JwtService({ secret: 'x'.repeat(40) }).signAsync({ sub: randomUUID() });
      await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
    });
  });
});

describe('Auth rate limit (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp(3);
  });

  afterAll(async () => {
    await app
      ?.get(PrismaService)
      .loginHistory.deleteMany({ where: { attemptedEmail: `ratelimit-${run}@test.salerent.dev` } });
    await app?.close();
  });

  it('IP당 분당 제한을 넘으면 429', async () => {
    const send = () =>
      request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: `ratelimit-${run}@test.salerent.dev`, password: 'x' });
    for (let i = 0; i < 3; i++) await send().expect(401);
    await send().expect(429);
  });
});
