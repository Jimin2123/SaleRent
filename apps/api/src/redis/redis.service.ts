import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

// ioredis 클라이언트를 그대로 상속해서 get/set/expire 등을 바로 쓴다 (PrismaService와 같은 방식)
@Injectable()
export class RedisService extends Redis implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  constructor(configService: ConfigService) {
    super(configService.getOrThrow<string>('REDIS_URL'), {
      // 비밀번호는 URL이 아니라 별도 변수로 받는다 (비어 있으면 인증 없음)
      password: configService.get<string>('REDIS_PASSWORD') || undefined,
      // 시작할 때 onModuleInit에서 연결해서, 연결 실패를 앱 시작 실패로 드러낸다
      lazyConnect: true,
    });

    // 연결이 끊겼다 복구되는 동안의 오류가 처리되지 않은 이벤트로 앱을 죽이지 않게 로그만 남긴다
    this.on('error', (error: Error) => this.logger.error(error.message));
  }

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    // 진행 중인 명령을 마친 뒤 연결을 닫는다
    await this.quit();
  }
}
