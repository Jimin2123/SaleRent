import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import helmet from 'helmet';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import swaggerConfig from './configs/swagger.config.js';

// "a, b" 형태의 환경변수를 목록으로 바꾼다 (빈 값은 제외)
function parseList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  const config = app.get(ConfigService);
  const isProduction = config.get<string>('NODE_ENV') === 'production';

  // SIGTERM·SIGINT를 받으면 onModuleDestroy를 실행한다 (Prisma DB 연결 정리 등)
  app.enableShutdownHooks();

  app.use(helmet());

  // 허용할 웹 주소 목록 (쉼표로 구분). 개발 환경은 Vite 기본 주소를 기본값으로 쓰고, 운영은 반드시 지정해야 한다
  const corsOrigins = parseList(config.get<string>('CORS_ORIGINS'));
  if (corsOrigins.length === 0 && !isProduction) {
    corsOrigins.push('http://localhost:5173');
  }
  app.enableCors({ origin: corsOrigins, credentials: true });

  // 모든 경로: /api/v1/...
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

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

  // Swagger 문서는 개발 환경에서만 공개. 운영에서 필요하면 SWAGGER_ENABLED=true
  const swaggerEnabled = config.get<string>('SWAGGER_ENABLED');
  if (swaggerEnabled ? swaggerEnabled === 'true' : !isProduction) {
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, swaggerConfig));
  }

  await app.listen(config.get<number>('PORT') ?? 3000);
}
await bootstrap();
