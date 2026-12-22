import { randomInt, randomUUID } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { TokenService } from './../src/auth/token.service.js';
import { configureApp } from './../src/configs/app.config.js';
import type { MemberRole } from './../src/generated/prisma/enums.js';
import type { MailMessage } from './../src/interfaces/mail.interface.js';
import { MailService } from './../src/mail/mail.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { listenLocal } from './helpers/listen.js';

// 요청 제한 카운터가 테스트끼리 섞이지 않도록 요청마다 다른 클라이언트 IP를 쓴다
function randomIp() {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
}

describe('직원 초대 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokens: TokenService;
  let mail: MailService;
  const userIds: string[] = [];
  const companyIds: string[] = [];

  function api(method: 'get' | 'post', path: string, token?: string, companyId?: string) {
    const req = request(app.getHttpServer() as App)
      [method](`/api/v1${path}`)
      .set('X-Forwarded-For', randomIp());
    if (token) req.set('Authorization', `Bearer ${token}`);
    if (companyId) req.set('X-Company-Id', companyId);
    return req;
  }

  // 대표 가입으로 회사를 만들고 대표의 액세스 토큰과 회사 id를 돌려준다
  async function newCompany(email = `owner-${randomUUID()}@example.com`) {
    const res = await api('post', '/auth/signup')
      .send({
        email,
        password: 'password1234',
        name: '김대표',
        company: {
          name: `렌탈-${randomUUID().slice(0, 8)}`,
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

  // 회사에 직원을 DB로 직접 넣고 액세스 토큰을 돌려준다
  async function newMember(companyId: string, role: MemberRole) {
    const user = await prisma.user.create({ data: { name: '이직원', email: `staff-${randomUUID()}@example.com` } });
    userIds.push(user.id);
    await prisma.companyMember.create({ data: { companyId, userId: user.id, role } });
    return (await tokens.issueTokens(user.id)).accessToken;
  }

  // 초대하고, 보낸 메일의 링크에서 토큰을 꺼내 돌려준다
  async function invite(token: string, companyId: string, email: string, role: MemberRole = 'STAFF') {
    const send = vi.spyOn(mail, 'send');
    const res = await api('post', '/invitations', token, companyId).send({ email, role }).expect(201);
    const message = send.mock.calls.at(-1)![0] as MailMessage;
    send.mockRestore();
    return { id: (res.body as { id: string }).id, linkToken: linkToken(message) };
  }

  function linkToken(message: MailMessage) {
    const match = /\/invite#token=([\w-]+)/.exec(message.text);
    return match![1];
  }

  // 초대로 가입한 사용자는 afterAll에서 회사 소속으로 찾아 지운다
  function signupByInvitation(linkToken: string, body: Record<string, unknown> = {}) {
    return api('post', '/auth/signup/invitation').send({
      token: linkToken,
      name: '박직원',
      password: 'password1234',
      ...body,
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    mail = app.get(MailService);
  });

  afterAll(async () => {
    const members = await prisma.companyMember.findMany({ where: { companyId: { in: companyIds } } });
    userIds.push(...members.map((m) => m.userId));
    await prisma.companyInvitation.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.companyMember.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  describe('초대 보내기', () => {
    it('초대하면 링크가 담긴 메일을 보내고 목록에 대기로 보인다', async () => {
      const { token, companyId } = await newCompany();
      const send = vi.spyOn(mail, 'send');

      const res = await api('post', '/invitations', token, companyId)
        .send({ email: ' New@Example.com ', role: 'MANAGER' })
        .expect(201);

      expect(res.body).toMatchObject({ inviteeEmail: 'new@example.com', role: 'MANAGER', status: 'PENDING' });
      expect(res.body).not.toHaveProperty('tokenHash');
      expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'new@example.com' }));
      expect((send.mock.calls[0][0] as MailMessage).text).toMatch(/http:\/\/localhost:5173\/invite#token=/);
      send.mockRestore();

      const list = await api('get', '/invitations', token, companyId).expect(200);
      expect(list.body).toEqual([
        expect.objectContaining({ inviteeEmail: 'new@example.com', invitedBy: { name: '김대표' } }),
      ]);
    });

    it('대기 중인 초대가 있거나 이미 소속된 이메일은 409', async () => {
      const ownerEmail = `owner-${randomUUID()}@example.com`;
      const { token, companyId } = await newCompany(ownerEmail);
      const email = `staff-${randomUUID()}@example.com`;
      await invite(token, companyId, email);

      await api('post', '/invitations', token, companyId).send({ email, role: 'STAFF' }).expect(409);
      await api('post', '/invitations', token, companyId).send({ email: ownerEmail, role: 'STAFF' }).expect(409);
    });

    it('기간이 지난 초대가 있는 이메일은 다시 초대할 수 있다', async () => {
      const { token, companyId } = await newCompany();
      const email = `staff-${randomUUID()}@example.com`;
      const { id } = await invite(token, companyId, email);
      await prisma.$executeRaw`UPDATE company_invitations SET created_at = now() - interval '8 days', expires_at = now() - interval '1 day' WHERE id = ${id}::uuid`;

      await invite(token, companyId, email);
      const old = await prisma.companyInvitation.findUniqueOrThrow({ where: { id } });
      expect(old.status).toBe('EXPIRED');
    });

    it('OWNER로는 초대할 수 없다', async () => {
      const { token, companyId } = await newCompany();
      await api('post', '/invitations', token, companyId)
        .send({ email: `x-${randomUUID()}@example.com`, role: 'OWNER' })
        .expect(400);
    });

    it('직원(STAFF)은 초대·목록·취소를 할 수 없고 매니저는 할 수 있다', async () => {
      const { token, companyId } = await newCompany();
      const { id } = await invite(token, companyId, `x-${randomUUID()}@example.com`);
      const staff = await newMember(companyId, 'STAFF');
      const manager = await newMember(companyId, 'MANAGER');

      await api('post', '/invitations', staff, companyId).send({ email: 'a@example.com', role: 'STAFF' }).expect(403);
      await api('get', '/invitations', staff, companyId).expect(403);
      await api('post', `/invitations/${id}/cancel`, staff, companyId).expect(403);
      await api('get', '/invitations', manager, companyId).expect(200);
    });

    it('다른 회사의 초대는 다시 보내거나 취소할 수 없다', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const { id } = await invite(a.token, a.companyId, `x-${randomUUID()}@example.com`);

      await api('post', `/invitations/${id}/resend`, b.token, b.companyId).expect(404);
      await api('post', `/invitations/${id}/cancel`, b.token, b.companyId).expect(404);
      const list = await api('get', '/invitations', b.token, b.companyId).expect(200);
      expect(list.body).toEqual([]);
    });

    it('메일을 못 보내면 503이고 초대를 남기지 않는다', async () => {
      const { token, companyId } = await newCompany();
      const send = vi.spyOn(mail, 'send').mockRejectedValueOnce(new Error('smtp down'));
      const email = `x-${randomUUID()}@example.com`;

      await api('post', '/invitations', token, companyId).send({ email, role: 'STAFF' }).expect(503);
      send.mockRestore();
      expect(await prisma.companyInvitation.count({ where: { companyId, inviteeEmail: email } })).toBe(0);
    });
  });

  describe('다시 보내기·취소', () => {
    it('다시 보내면 기존 링크는 못 쓰고 새 링크로 가입한다', async () => {
      const { token, companyId } = await newCompany();
      const { id, linkToken: oldToken } = await invite(token, companyId, `x-${randomUUID()}@example.com`);
      const send = vi.spyOn(mail, 'send');

      await api('post', `/invitations/${id}/resend`, token, companyId).expect(200);
      const newToken = linkToken(send.mock.calls[0][0] as MailMessage);
      send.mockRestore();

      await api('post', '/invitation-links/preview').send({ token: oldToken }).expect(404);
      await api('post', '/invitation-links/preview').send({ token: newToken }).expect(200);
    });

    it('취소한 초대의 링크는 쓸 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const { id, linkToken: t } = await invite(token, companyId, `x-${randomUUID()}@example.com`);

      await api('post', `/invitations/${id}/cancel`, token, companyId).expect(204);
      await api('post', '/invitation-links/preview').send({ token: t }).expect(404);
      await api('post', `/invitations/${id}/cancel`, token, companyId).expect(404);
    });
  });

  describe('링크로 가입', () => {
    it('링크로 들어오면 회사와 역할을 보고, 새 계정으로 가입하면 바로 합류한다', async () => {
      const { token, companyId } = await newCompany();
      const email = `new-${randomUUID()}@example.com`;
      const { linkToken: t } = await invite(token, companyId, email, 'MANAGER');

      const preview = await api('post', '/invitation-links/preview').send({ token: t }).expect(200);
      expect(preview.body).toMatchObject({ role: 'MANAGER', inviteeEmail: email, hasAccount: false });

      const res = await signupByInvitation(t, { name: '정가입' });
      expect(res.status).toBe(201);
      const accessToken = (res.body as { accessToken: string }).accessToken;
      expect(res.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringContaining('refresh_token=')]));

      const me = await api('get', '/auth/me', accessToken).expect(200);
      expect(me.body).toMatchObject({ email, memberships: [{ company: { id: companyId }, role: 'MANAGER' }] });
      await api('post', '/auth/login').send({ email, password: 'password1234' }).expect(200);
    });

    it('이미 쓴 링크로는 다시 가입할 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const { linkToken: t } = await invite(token, companyId, `new-${randomUUID()}@example.com`);

      expect((await signupByInvitation(t, { name: '한번만' })).status).toBe(201);
      expect((await signupByInvitation(t, { name: '두번째' })).status).toBe(404);
    });

    it('기간이 지난 링크로는 가입할 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const { id, linkToken: t } = await invite(token, companyId, `new-${randomUUID()}@example.com`);
      await prisma.$executeRaw`UPDATE company_invitations SET created_at = now() - interval '8 days', expires_at = now() - interval '1 day' WHERE id = ${id}::uuid`;

      expect((await signupByInvitation(t)).status).toBe(404);
    });

    it('이미 가입한 이메일이면 새 계정으로는 409', async () => {
      const ownerEmail = `owner-${randomUUID()}@example.com`;
      await newCompany(ownerEmail);
      const other = await newCompany();
      const { linkToken: t } = await invite(other.token, other.companyId, ownerEmail);

      const preview = await api('post', '/invitation-links/preview').send({ token: t }).expect(200);
      expect(preview.body).toMatchObject({ hasAccount: true });
      expect((await signupByInvitation(t)).status).toBe(409);
    });
  });

  describe('기존 계정으로 수락', () => {
    it('다른 회사 대표도 로그인해서 수락하면 두 회사에 소속된다', async () => {
      const ownerEmail = `owner-${randomUUID()}@example.com`;
      const mine = await newCompany(ownerEmail);
      const other = await newCompany();
      const { linkToken: t } = await invite(other.token, other.companyId, ownerEmail.toUpperCase());

      const res = await api('post', '/invitation-links/accept', mine.token).send({ token: t }).expect(200);
      expect(res.body).toMatchObject({ company: { id: other.companyId }, role: 'STAFF' });

      const me = await api('get', '/auth/me', mine.token).expect(200);
      expect((me.body as { memberships: unknown[] }).memberships).toHaveLength(2);
      await api('post', '/invitation-links/accept', mine.token).send({ token: t }).expect(404);
    });

    it('초대받은 이메일이 아닌 계정은 수락할 수 없다', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const { linkToken: t } = await invite(a.token, a.companyId, `x-${randomUUID()}@example.com`);

      await api('post', '/invitation-links/accept', b.token).send({ token: t }).expect(403);
    });

    it('로그인하지 않으면 수락할 수 없다', async () => {
      const a = await newCompany();
      const { linkToken: t } = await invite(a.token, a.companyId, `x-${randomUUID()}@example.com`);
      await api('post', '/invitation-links/accept').send({ token: t }).expect(401);
    });

    it('퇴사했던 직원이 다시 수락하면 기존 소속을 되살린다', async () => {
      const ownerEmail = `owner-${randomUUID()}@example.com`;
      const mine = await newCompany(ownerEmail);
      const other = await newCompany();
      const user = await prisma.user.findFirstOrThrow({ where: { email: ownerEmail } });
      const left = await prisma.companyMember.create({
        data: { companyId: other.companyId, userId: user.id, role: 'MANAGER', status: 'LEFT', leftAt: new Date() },
      });
      const { linkToken: t } = await invite(other.token, other.companyId, ownerEmail);

      await api('post', '/invitation-links/accept', mine.token).send({ token: t }).expect(200);
      const member = await prisma.companyMember.findUniqueOrThrow({ where: { id: left.id } });
      expect(member).toMatchObject({ status: 'ACTIVE', role: 'STAFF', leftAt: null });
    });

    it('어느 회사에도 재직 중이 아닌 사람도 로그인해서 다른 회사 초대를 수락한다', async () => {
      const a = await newCompany();
      const email = `ex-${randomUUID()}@example.com`;
      const first = await invite(a.token, a.companyId, email);
      await signupByInvitation(first.linkToken).expect(201);
      await prisma.companyMember.updateMany({
        where: { companyId: a.companyId, user: { email } },
        data: { status: 'LEFT', leftAt: new Date() },
      });
      const b = await newCompany();
      const second = await invite(b.token, b.companyId, email);

      const login = await api('post', '/auth/login').send({ email, password: 'password1234' }).expect(200);
      const token = (login.body as { accessToken: string }).accessToken;
      await api('post', '/invitation-links/accept', token).send({ token: second.linkToken }).expect(200);

      const me = await api('get', '/auth/me', token).expect(200);
      expect(me.body).toMatchObject({ memberships: [{ company: { id: b.companyId } }] });
    });
  });
});
