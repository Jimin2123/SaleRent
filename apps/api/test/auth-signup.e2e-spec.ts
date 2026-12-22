import { randomInt, randomUUID } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configs/app.config.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { isUniqueViolation } from './../src/utils/prisma.util.js';
import { listenLocal } from './helpers/listen.js';

const SIGNUP = '/api/v1/auth/signup';

// 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

function signupBody(email: string) {
  return {
    email,
    password: 'password1234',
    name: '김대표',
    phone: '01012345678',
    company: {
      name: '테스트렌탈',
      companyType: 'INDIVIDUAL',
      businessRegistrationNo: '1234567890',
      representativeName: '김대표',
      businessType: '서비스업',
      businessItem: '렌탈업',
      zonecode: '06236',
      address: '서울 강남구 테헤란로 1',
    },
  };
}

describe('POST /auth/signup (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const emails: string[] = [];

  // 테스트마다 겹치지 않는 이메일 (대문자를 섞어 소문자 저장을 확인)
  function newEmail() {
    const email = `Owner-${randomUUID()}@Example.com`;
    emails.push(email.toLowerCase());
    return email;
  }

  function signup(body: object, ip = randomIp()) {
    return request(app.getHttpServer() as App)
      .post(SIGNUP)
      .set('X-Forwarded-For', ip)
      .send(body);
  }

  beforeAll(async () => {
    // supertest 요청은 loopback에서 오므로, 그 프록시가 보낸 X-Forwarded-For를 믿게 한다
    process.env.TRUST_PROXY = 'loopback';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
    prisma = app.get(PrismaService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('사용자·계정·회사·OWNER 멤버를 만든다', async () => {
    const email = newEmail();
    const res = await signup(signupBody(email)).expect(201);

    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const account = await prisma.account.findUniqueOrThrow({
      where: { provider_providerUserId: { provider: 'LOCAL', providerUserId: email.toLowerCase() } },
      include: { user: { include: { memberships: { include: { company: true } } } } },
    });
    expect(account.passwordHash).not.toBe('password1234');
    expect(account.user.email).toBe(email.toLowerCase());
    expect(account.user.memberships).toHaveLength(1);

    const [member] = account.user.memberships;
    expect(member.role).toBe('OWNER');
    expect(member.status).toBe('ACTIVE');
    expect(member.company.name).toBe('테스트렌탈');
    expect(member.company).toMatchObject({ businessType: '서비스업', businessItem: '렌탈업' });

    // 가입하면 바로 로그인된다: 액세스 토큰은 본문, 리프레시 토큰은 httpOnly 쿠키
    expect(res.body).toEqual({ accessToken: expect.any(String) });
    const cookies = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
    const refresh = cookies.find((c) => c.startsWith('refresh_token='));
    expect(refresh).toMatch(/HttpOnly/i);
    expect(refresh).toMatch(/SameSite=Strict/i);

    // 받은 액세스 토큰으로 내 정보를 바로 조회할 수 있다
    const me = await request(app.getHttpServer() as App)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${(res.body as { accessToken: string }).accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({
      id: account.user.id,
      email: email.toLowerCase(),
      memberships: [{ company: { id: member.company.id, name: '테스트렌탈' }, role: 'OWNER' }],
    });
  });

  it('이미 가입한 이메일이면 대소문자와 관계없이 409', async () => {
    const email = newEmail();
    await signup(signupBody(email)).expect(201);
    await signup(signupBody(email.toUpperCase())).expect(409);
  });

  it.each([
    ['이메일 형식 오류', { email: 'not-an-email' }],
    ['짧은 비밀번호', { password: 'short' }],
    ['사업자등록번호 형식 오류', { company: { ...signupBody('').company, businessRegistrationNo: '123-45-67890' } }],
    ['회사 정보 누락', { company: undefined }],
    ['정의되지 않은 필드', { role: 'MANAGER' }],
  ])('입력이 잘못되면 400 (%s)', async (_, override) => {
    const email = newEmail();
    await signup({ ...signupBody(email), ...override }).expect(400);
  });

  it('DB도 탈퇴하지 않은 사용자끼리 이메일 중복을 막는다 (대소문자 무시)', async () => {
    const email = newEmail().toLowerCase();
    await prisma.user.create({ data: { name: '첫째', email } });

    const error: unknown = await prisma.user
      .create({ data: { name: '둘째', email: email.toUpperCase() } })
      .catch((e) => e);
    expect(isUniqueViolation(error, 'uk_users_active_email')).toBe(true);

    // 탈퇴한 사용자와는 겹쳐도 되고, 이메일이 없는 사용자는 여러 명 가능
    await prisma.user.create({ data: { name: '탈퇴', email, status: 'WITHDRAWN', withdrawnAt: new Date() } });
    const noEmail = await Promise.all([1, 2].map((i) => prisma.user.create({ data: { name: `무메일${i}` } })));
    await prisma.user.deleteMany({ where: { id: { in: noEmail.map((u) => u.id) } } });
  });

  it('중간에 실패하면 아무것도 남기지 않는다', async () => {
    const email = newEmail();
    // 트랜잭션 안에서 회사 생성이 실패하도록 만든다 (사용자·계정은 이미 만든 뒤)
    const realTransaction = prisma.$transaction.bind(prisma);
    vi.spyOn(prisma, '$transaction').mockImplementation(((fn: (tx: unknown) => Promise<unknown>) =>
      realTransaction((tx) =>
        fn(
          new Proxy(tx, {
            get: (target, key) =>
              key === 'company'
                ? {
                    create: () => {
                      throw new Error('강제 실패');
                    },
                  }
                : Reflect.get(target, key),
          }),
        ),
      )) as never);

    await signup(signupBody(email)).expect(500);

    expect(await prisma.user.count({ where: { email: email.toLowerCase() } })).toBe(0);
    expect(await prisma.account.count({ where: { providerUserId: email.toLowerCase() } })).toBe(0);
  });

  it('같은 IP는 10분에 5회까지만 가입을 시도할 수 있다 (429)', async () => {
    const ip = randomIp();
    // 검증 실패 요청도 횟수에 들어간다 (계정을 만들지 않고 횟수만 채운다)
    for (let i = 0; i < 5; i++) {
      await signup({}, ip).expect(400);
    }
    await signup({}, ip).expect(429);
    // 다른 IP는 영향을 받지 않는다
    await signup({}, randomIp()).expect(400);
  });
});
