import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configs/app.config.js';
import { listenLocal } from './helpers/listen.js';

describe('AppController (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await listenLocal(app);
  });

  it('/api/v1 (GET)', () => {
    return request(app.getHttpServer() as App)
      .get('/api/v1')
      .expect(200)
      .expect('Hello World!');
  });

  it('보안 헤더를 보내고 iframe 삽입을 막는다', async () => {
    const res = await request(app.getHttpServer() as App).get('/api/v1');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  afterEach(async () => {
    await app.close();
  });
});
