import { randomInt } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configs/app.config.js';
import { listenLocal } from './helpers/listen.js';

// 로그인 CSRF 방지: 다른 사이트가 preflight 없이 보낼 수 있는 form·text 본문은 인증 API가 받지 않는다
describe('인증 API는 JSON 본문만 받는다 (e2e)', () => {
  let app: NestExpressApplication;

  function post(path: string) {
    return request(app.getHttpServer() as App)
      .post(`/api/v1/auth${path}`)
      .set('X-Forwarded-For', `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const paths = ['/login', '/signup', '/social/exchange', '/social/signup', '/social/signup/prefill'];

  it.each(paths)('%s: form 전송은 415', async (path) => {
    await post(path).type('form').send('email=attacker@example.com&password=password1234&code=x&ticket=x').expect(415);
  });

  it.each(paths)('%s: text/plain은 415', async (path) => {
    await post(path).set('Content-Type', 'text/plain').send('{"code":"x"}').expect(415);
  });

  it('multipart 전송도 415', async () => {
    await post('/login').field('email', 'attacker@example.com').field('password', 'password1234').expect(415);
  });

  it('JSON 요청은 지금처럼 검증까지 간다', async () => {
    // 틀린 로그인 정보면 401, 형식이 틀리면 400 (415가 아님)
    await post('/login').send({ email: 'nobody@example.com', password: 'password1234' }).expect(401);
    await post('/social/exchange').set('Content-Type', 'application/json; charset=utf-8').send('{}').expect(400);
  });

  it('본문 없는 요청(리프레시·로그아웃)은 그대로 처리한다', async () => {
    await post('/refresh').expect(401);
    await post('/logout').expect(204);
  });
});
