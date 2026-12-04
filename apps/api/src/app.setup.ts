import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common/pipes/index.js';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

// main.ts와 e2e 테스트가 같은 설정을 쓰도록 분리
export function configureApp(app: INestApplication): void {
  app.use(helmet());
  app.use(cookieParser());

  // 웹에서 Refresh Token 쿠키를 주고받으려면 credentials 허용이 필요하다
  const webOrigins = app
    .get(ConfigService)
    .getOrThrow<string>('WEB_ORIGIN')
    .split(',')
    .map((o) => o.trim());
  app.enableCors({ origin: webOrigins, credentials: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
}
