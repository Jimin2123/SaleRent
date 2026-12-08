import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// main.ts와 같은 전역 파이프로 검증한다
function validationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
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
      zonecode: '06236',
      address: '서울 강남구 테헤란로 1',
    },
  };
}

describe('POST /auth/signup (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const emails: string[] = [];

  // 테스트마다 겹치지 않는 이메일 (대문자를 섞어 소문자 저장을 확인)
  function newEmail() {
    const email = `Owner-${randomUUID()}@Example.com`;
    emails.push(email.toLowerCase());
    return email;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(validationPipe());
    await app.init();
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
  });

  it('사용자·계정·회사·OWNER 멤버를 만든다', async () => {
    const email = newEmail();
    const res = await request(app.getHttpServer()).post('/auth/signup').send(signupBody(email)).expect(201);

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

    expect(res.body).toEqual({
      user: { id: account.user.id, name: '김대표', email: email.toLowerCase() },
      company: { id: member.company.id, name: '테스트렌탈' },
      role: 'OWNER',
    });
  });

  it('이미 가입한 이메일이면 대소문자와 관계없이 409', async () => {
    const email = newEmail();
    await request(app.getHttpServer()).post('/auth/signup').send(signupBody(email)).expect(201);
    await request(app.getHttpServer()).post('/auth/signup').send(signupBody(email.toUpperCase())).expect(409);
  });

  it.each([
    ['이메일 형식 오류', { email: 'not-an-email' }],
    ['짧은 비밀번호', { password: 'short' }],
    ['사업자등록번호 형식 오류', { company: { ...signupBody('').company, businessRegistrationNo: '123-45-67890' } }],
    ['회사 정보 누락', { company: undefined }],
    ['정의되지 않은 필드', { role: 'MANAGER' }],
  ])('입력이 잘못되면 400 (%s)', async (_, override) => {
    const email = newEmail();
    await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ ...signupBody(email), ...override })
      .expect(400);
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

    await request(app.getHttpServer()).post('/auth/signup').send(signupBody(email)).expect(500);

    expect(await prisma.user.count({ where: { email: email.toLowerCase() } })).toBe(0);
    expect(await prisma.account.count({ where: { providerUserId: email.toLowerCase() } })).toBe(0);
  });
});
