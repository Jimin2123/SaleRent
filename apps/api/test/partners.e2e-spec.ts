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

describe('거래처·담당자·장소 (e2e)', () => {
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

  async function createPartner(token: string, companyId: string, body: Record<string, unknown>) {
    const res = await call('post', '/partners', token, companyId).send(body).expect(201);
    return res.body as { id: string } & Record<string, unknown>;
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
    await prisma.partnerContact.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.partnerSite.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.partner.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.companyMember.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  describe('등록', () => {
    it('이름과 구분만으로 등록하면 매출거래처로 만든다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: ' 홍길동 ' });
      expect(partner).toMatchObject({ name: '홍길동', isSupplier: false, isCustomer: true, status: 'ACTIVE' });
    });

    it('매입·매출 둘 다 선택할 수 있다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, {
        partyType: 'BUSINESS',
        name: '한빛상사',
        isSupplier: true,
        isCustomer: true,
        businessRegistrationNo: '1112233333',
      });
      expect(partner).toMatchObject({ isSupplier: true, isCustomer: true, businessRegistrationNo: '1112233333' });
    });

    it('매입·매출을 둘 다 빼면 400', async () => {
      const { token, companyId } = await newCompany();
      await call('post', '/partners', token, companyId)
        .send({ partyType: 'BUSINESS', name: '한빛상사', isSupplier: false, isCustomer: false })
        .expect(400);
    });

    it('이름이 비었거나 사업자번호 형식이 틀리면 400', async () => {
      const { token, companyId } = await newCompany();
      await call('post', '/partners', token, companyId).send({ partyType: 'INDIVIDUAL', name: ' ' }).expect(400);
      await call('post', '/partners', token, companyId)
        .send({ partyType: 'BUSINESS', name: '한빛상사', businessRegistrationNo: '123' })
        .expect(400);
    });

    it('개인 거래처는 사업자 정보를 저장하지 않는다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, {
        partyType: 'INDIVIDUAL',
        name: '홍길동',
        businessRegistrationNo: '1112233333',
        representativeName: '홍길동',
      });
      expect(partner).toMatchObject({ businessRegistrationNo: null, representativeName: null });
    });

    it('담당자를 함께 받아 거래처와 같이 저장한다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, {
        partyType: 'BUSINESS',
        name: '한빛학원',
        contacts: [
          { name: ' 김실장 ', title: '행정실장' },
          { name: '이원장', isPrimary: true },
        ],
      });
      expect(partner).toMatchObject({
        name: '한빛학원',
        contacts: [
          { name: '이원장', isPrimary: true },
          { name: '김실장', title: '행정실장', isPrimary: false },
        ],
      });
    });

    it('대표 담당자가 둘이거나 담당자 입력이 틀리면 거래처도 만들지 않는다', async () => {
      const { token, companyId } = await newCompany();
      await call('post', '/partners', token, companyId)
        .send({
          partyType: 'BUSINESS',
          name: '한빛학원',
          contacts: [
            { name: '김실장', isPrimary: true },
            { name: '이원장', isPrimary: true },
          ],
        })
        .expect(400);
      await call('post', '/partners', token, companyId)
        .send({ partyType: 'BUSINESS', name: '한빛학원', contacts: [{ name: ' ' }] })
        .expect(400);
      expect(await prisma.partner.count({ where: { companyId } })).toBe(0);
    });

    it('직원도 등록할 수 있다', async () => {
      const { companyId } = await newCompany();
      const staff = await newMember(companyId, 'STAFF');
      await createPartner(staff, companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
    });
  });

  describe('목록·상세', () => {
    it('이름·사업자번호·전화로 찾고 매입/매출·상태로 거른다', async () => {
      const { token, companyId } = await newCompany();
      const a = await createPartner(token, companyId, {
        partyType: 'BUSINESS',
        name: '한빛상사',
        isSupplier: true,
        isCustomer: false,
        businessRegistrationNo: '1112233333',
      });
      const b = await createPartner(token, companyId, {
        partyType: 'INDIVIDUAL',
        name: '홍길동',
        phone: '010-1234-5678',
      });
      const ids = async (query: string) => {
        const res = await call('get', `/partners?${query}`, token, companyId).expect(200);
        return (res.body as { items: { id: string }[] }).items.map((p) => p.id);
      };
      expect(await ids('q=한빛')).toEqual([a.id]);
      expect(await ids('q=1112233')).toEqual([a.id]);
      expect(await ids('q=1234-5678')).toEqual([b.id]);
      expect(await ids('role=SUPPLIER')).toEqual([a.id]);
      expect(await ids('role=CUSTOMER')).toEqual([b.id]);
      expect(await ids('status=SUSPENDED')).toEqual([]);
    });

    it('페이지 단위로 나눠 주고 전체 개수를 알려 준다', async () => {
      const { token, companyId } = await newCompany();
      for (const name of ['가', '나', '다']) await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name });
      const res = await call('get', '/partners?page=2&size=2', token, companyId).expect(200);
      expect(res.body).toMatchObject({ total: 3, page: 2, size: 2, items: [{ name: '다' }] });
    });

    it('다른 회사 거래처는 목록에 없고 상세는 404', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const partner = await createPartner(a.token, a.companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
      const res = await call('get', '/partners', b.token, b.companyId).expect(200);
      expect(res.body).toMatchObject({ total: 0, items: [] });
      await call('get', `/partners/${partner.id}`, b.token, b.companyId).expect(404);
      await call('get', `/partners/${partner.id}`, a.token, a.companyId).expect(200);
    });
  });

  describe('수정', () => {
    it('보낸 항목만 바꾸고 null로 선택 항목을 비운다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, {
        partyType: 'INDIVIDUAL',
        name: '홍길동',
        phone: '010-1234-5678',
        memo: '단골',
      });
      const res = await call('patch', `/partners/${partner.id}`, token, companyId)
        .send({ name: '홍길순', phone: null })
        .expect(200);
      expect(res.body).toMatchObject({ name: '홍길순', phone: null, memo: '단골' });
    });

    it('필수 항목을 null로 비우거나 매입·매출을 둘 다 끄면 400', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
      await call('patch', `/partners/${partner.id}`, token, companyId).send({ name: null }).expect(400);
      await call('patch', `/partners/${partner.id}`, token, companyId).send({ isCustomer: false }).expect(400);
    });

    it('사업자에서 개인으로 바꾸면 사업자 정보를 비운다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, {
        partyType: 'BUSINESS',
        name: '한빛상사',
        businessRegistrationNo: '1112233333',
        businessType: '도소매',
      });
      const res = await call('patch', `/partners/${partner.id}`, token, companyId)
        .send({ partyType: 'INDIVIDUAL' })
        .expect(200);
      expect(res.body).toMatchObject({ partyType: 'INDIVIDUAL', businessRegistrationNo: null, businessType: null });
    });

    it('다른 회사 거래처는 404', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const partner = await createPartner(a.token, a.companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
      await call('patch', `/partners/${partner.id}`, b.token, b.companyId).send({ name: '바꿈' }).expect(404);
    });
  });

  describe('상태 변경', () => {
    it('매니저 이상만 바꿀 수 있다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
      const staff = await newMember(companyId, 'STAFF');
      const manager = await newMember(companyId, 'MANAGER');
      const path = `/partners/${partner.id}/status`;
      await call('patch', path, staff, companyId).send({ status: 'SUSPENDED' }).expect(403);
      const res = await call('patch', path, manager, companyId).send({ status: 'SUSPENDED' }).expect(200);
      expect(res.body).toMatchObject({ status: 'SUSPENDED' });
      await call('patch', path, token, companyId).send({ status: 'ACTIVE' }).expect(200);
    });

    it('다른 회사 거래처는 404', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const partner = await createPartner(a.token, a.companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
      await call('patch', `/partners/${partner.id}/status`, b.token, b.companyId)
        .send({ status: 'CLOSED' })
        .expect(404);
    });
  });

  describe('사업자번호 중복 확인', () => {
    it('같은 회사의 같은 사업자번호 거래처만 돌려준다', async () => {
      const a = await newCompany();
      const b = await newCompany();
      const body = { partyType: 'BUSINESS', name: '한빛상사', businessRegistrationNo: '1112233333' };
      const mine = await createPartner(a.token, a.companyId, body);
      await createPartner(b.token, b.companyId, body);
      const res = await call(
        'get',
        '/partners/duplicates?businessRegistrationNo=1112233333',
        a.token,
        a.companyId,
      ).expect(200);
      expect(res.body).toEqual([{ id: mine.id, name: '한빛상사', status: 'ACTIVE' }]);
    });
  });

  describe('담당자', () => {
    async function setup() {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'BUSINESS', name: '한빛학원' });
      const base = `/partners/${partner.id}/contacts`;
      const add = async (body: Record<string, unknown>) => {
        const res = await call('post', base, token, companyId).send(body).expect(201);
        return res.body as { id: string } & Record<string, unknown>;
      };
      const primaryIds = async () => {
        const res = await call('get', base, token, companyId).expect(200);
        return (res.body as { id: string; isPrimary: boolean }[]).filter((c) => c.isPrimary).map((c) => c.id);
      };
      return { token, companyId, partner, base, add, primaryIds };
    }

    it('등록하고 목록은 대표가 먼저 나온다', async () => {
      const { token, companyId, base, add } = await setup();
      const a = await add({ name: ' 김실장 ', title: '행정실장' });
      const b = await add({ name: '이원장', isPrimary: true });
      expect(a).toMatchObject({ name: '김실장', isPrimary: false, isActive: true });
      const res = await call('get', base, token, companyId).expect(200);
      expect((res.body as { id: string }[]).map((c) => c.id)).toEqual([b.id, a.id]);
    });

    it('다른 사람을 대표로 정하면 기존 대표는 해제된다', async () => {
      const { token, companyId, base, add, primaryIds } = await setup();
      const a = await add({ name: '김실장', isPrimary: true });
      const b = await add({ name: '이원장', isPrimary: true });
      expect(await primaryIds()).toEqual([b.id]);
      await call('patch', `${base}/${a.id}`, token, companyId).send({ isPrimary: true }).expect(200);
      expect(await primaryIds()).toEqual([a.id]);
    });

    it('비활성으로 바꾸면 대표에서 빠지고, 비활성은 대표가 될 수 없다', async () => {
      const { token, companyId, base, add, primaryIds } = await setup();
      const a = await add({ name: '김실장', isPrimary: true });
      const res = await call('patch', `${base}/${a.id}`, token, companyId).send({ isActive: false }).expect(200);
      expect(res.body).toMatchObject({ isActive: false, isPrimary: false });
      expect(await primaryIds()).toEqual([]);
      await call('patch', `${base}/${a.id}`, token, companyId).send({ isPrimary: true }).expect(400);
      await call('patch', `${base}/${a.id}`, token, companyId).send({ isActive: true, isPrimary: true }).expect(200);
      expect(await primaryIds()).toEqual([a.id]);
    });

    it('이름을 비우면 400, 선택 항목은 null로 비운다', async () => {
      const { token, companyId, base, add } = await setup();
      await call('post', base, token, companyId).send({ name: ' ' }).expect(400);
      const a = await add({ name: '김실장', phone: '010-1111-2222' });
      await call('patch', `${base}/${a.id}`, token, companyId).send({ name: null }).expect(400);
      const res = await call('patch', `${base}/${a.id}`, token, companyId).send({ phone: null }).expect(200);
      expect(res.body).toMatchObject({ name: '김실장', phone: null });
    });

    it('다른 회사 거래처의 담당자는 보거나 고칠 수 없다', async () => {
      const { base, add } = await setup();
      const a = await add({ name: '김실장' });
      const other = await newCompany();
      await call('get', base, other.token, other.companyId).expect(404);
      await call('post', base, other.token, other.companyId).send({ name: '침입' }).expect(404);
      await call('patch', `${base}/${a.id}`, other.token, other.companyId).send({ name: '바꿈' }).expect(404);
    });

    it('다른 거래처 경로로는 담당자를 고칠 수 없다', async () => {
      const { token, companyId, add } = await setup();
      const a = await add({ name: '김실장' });
      const another = await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });
      await call('patch', `/partners/${another.id}/contacts/${a.id}`, token, companyId)
        .send({ name: '바꿈' })
        .expect(404);
    });
  });

  describe('장소', () => {
    it('등록·목록·수정하고 비활성으로 바꿀 수 있다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'BUSINESS', name: '한빛학원' });
      const base = `/partners/${partner.id}/sites`;
      const created = await call('post', base, token, companyId)
        .send({ name: ' 본관 2층 ', zonecode: '06236', address: '서울 강남구 테헤란로 1' })
        .expect(201);
      const site = created.body as { id: string };
      expect(site).toMatchObject({ name: '본관 2층', isActive: true });
      await call('post', base, token, companyId).send({ name: '분관', zonecode: '123' }).expect(400);
      const updated = await call('patch', `${base}/${site.id}`, token, companyId)
        .send({ isActive: false, address: null })
        .expect(200);
      expect(updated.body).toMatchObject({ name: '본관 2층', isActive: false, address: null });
      const list = await call('get', base, token, companyId).expect(200);
      expect(list.body).toMatchObject([{ id: site.id }]);
    });

    it('다른 회사 거래처의 장소는 보거나 고칠 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'BUSINESS', name: '한빛학원' });
      const base = `/partners/${partner.id}/sites`;
      const site = (await call('post', base, token, companyId).send({ name: '본관' }).expect(201)).body as {
        id: string;
      };
      const other = await newCompany();
      await call('get', base, other.token, other.companyId).expect(404);
      await call('post', base, other.token, other.companyId).send({ name: '침입' }).expect(404);
      await call('patch', `${base}/${site.id}`, other.token, other.companyId).send({ name: '바꿈' }).expect(404);
    });
  });

  describe('상세에 담당자·장소 포함', () => {
    it('거래처 상세에 담당자(대표 먼저)와 장소를 담는다', async () => {
      const { token, companyId } = await newCompany();
      const partner = await createPartner(token, companyId, { partyType: 'BUSINESS', name: '한빛학원' });
      await call('post', `/partners/${partner.id}/contacts`, token, companyId).send({ name: '김실장' }).expect(201);
      await call('post', `/partners/${partner.id}/contacts`, token, companyId)
        .send({ name: '이원장', isPrimary: true })
        .expect(201);
      await call('post', `/partners/${partner.id}/sites`, token, companyId).send({ name: '본관' }).expect(201);
      const res = await call('get', `/partners/${partner.id}`, token, companyId).expect(200);
      expect(res.body).toMatchObject({
        contacts: [{ name: '이원장' }, { name: '김실장' }],
        sites: [{ name: '본관' }],
      });
    });
  });

  describe('담당 직원', () => {
    // 직원을 넣고 회사 멤버 id를 돌려준다
    async function memberId(companyId: string, role: MemberRole = 'STAFF') {
      await newMember(companyId, role);
      const member = await prisma.companyMember.findFirstOrThrow({
        where: { companyId, role },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      return member.id;
    }

    it('등록·수정 때 담당 직원을 정하고 비우며, 목록·상세에 이름이 보인다', async () => {
      const { token, companyId } = await newCompany();
      const staffId = await memberId(companyId);
      const partner = await createPartner(token, companyId, {
        partyType: 'INDIVIDUAL',
        name: '홍길동',
        managerMemberId: staffId,
      });
      expect(partner).toMatchObject({ managerMember: { id: staffId, status: 'ACTIVE', user: { name: '이직원' } } });

      const list = await call('get', '/partners', token, companyId).expect(200);
      expect(list.body).toMatchObject({ items: [{ managerMember: { user: { name: '이직원' } } }] });

      await call('patch', `/partners/${partner.id}`, token, companyId).send({ managerMemberId: null }).expect(200);
      const detail = await call('get', `/partners/${partner.id}`, token, companyId).expect(200);
      expect(detail.body).toMatchObject({ managerMemberId: null, managerMember: null });
    });

    it('담당 직원으로 목록을 거른다', async () => {
      const { token, companyId } = await newCompany();
      const staffId = await memberId(companyId);
      await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: '맡은곳', managerMemberId: staffId });
      await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: '안맡은곳' });

      const res = await call('get', `/partners?managerMemberId=${staffId}`, token, companyId).expect(200);
      expect((res.body as { items: { name: string }[] }).items.map((p) => p.name)).toEqual(['맡은곳']);
    });

    it('다른 회사 직원이나 정지·퇴사한 직원은 담당으로 정할 수 없다', async () => {
      const { token, companyId } = await newCompany();
      const other = await newCompany();
      const otherStaffId = await memberId(other.companyId);
      const suspendedId = await memberId(companyId);
      await prisma.companyMember.update({ where: { id: suspendedId }, data: { status: 'SUSPENDED' } });
      const partner = await createPartner(token, companyId, { partyType: 'INDIVIDUAL', name: '홍길동' });

      for (const id of [otherStaffId, suspendedId]) {
        await call('post', '/partners', token, companyId)
          .send({ partyType: 'INDIVIDUAL', name: '실패', managerMemberId: id })
          .expect(400);
        await call('patch', `/partners/${partner.id}`, token, companyId).send({ managerMemberId: id }).expect(400);
      }
    });

    it('정지된 담당 직원도 이름은 계속 보인다', async () => {
      const { token, companyId } = await newCompany();
      const staffId = await memberId(companyId);
      const partner = await createPartner(token, companyId, {
        partyType: 'INDIVIDUAL',
        name: '홍길동',
        managerMemberId: staffId,
      });
      await prisma.companyMember.update({ where: { id: staffId }, data: { status: 'SUSPENDED' } });

      const res = await call('get', `/partners/${partner.id}`, token, companyId).expect(200);
      expect(res.body).toMatchObject({ managerMember: { status: 'SUSPENDED', user: { name: '이직원' } } });
    });
  });
});
