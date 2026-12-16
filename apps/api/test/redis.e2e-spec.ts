import * as path from 'path';
import { fileURLToPath } from 'url';

import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';

import { RedisModule } from '../src/redis/redis.module.js';
import { RedisService } from '../src/redis/redis.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 실행 중인 Redis가 필요하다 (docker compose up -d redis)
describe('RedisModule (e2e)', () => {
  let moduleRef: TestingModule;
  let redis: RedisService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, envFilePath: [path.resolve(__dirname, '../../../.env')] }),
        RedisModule,
      ],
    }).compile();
    await moduleRef.init();
    redis = moduleRef.get(RedisService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('값을 저장하고 읽는다', async () => {
    await redis.set('test:redis-module', 'ok', 'EX', 10);
    expect(await redis.get('test:redis-module')).toBe('ok');
    await redis.del('test:redis-module');
  });

  it('만료 시간이 적용된다', async () => {
    await redis.set('test:redis-ttl', '1', 'EX', 10);
    const ttl = await redis.ttl('test:redis-ttl');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(10);
    await redis.del('test:redis-ttl');
  });
});
