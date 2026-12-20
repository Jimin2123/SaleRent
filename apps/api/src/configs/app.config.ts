import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

// TRUST_PROXY 값을 express의 'trust proxy' 설정으로 바꾼다
// 비우면 false(프록시 헤더를 믿지 않음). 숫자는 앞단 프록시 개수, 그 밖의 값은 주소 목록 (예: loopback, 10.0.0.0/8)
// true는 환경변수 검증(env.config.ts)에서 막는다
export function parseTrustProxy(value: string | undefined): false | number | string {
  const v = value?.trim();
  if (!v || v === 'false') return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

// main.ts와 e2e 테스트가 함께 쓰는 앱 설정 (보안 헤더, 경로, 검증, 프록시, 쿠키)
export function configureApp(app: NestExpressApplication) {
  const config = app.get(ConfigService);

  // 보안 헤더. API 응답은 화면에 띄울 일이 없으므로 iframe 삽입을 모두 막는다 (기본값은 같은 출처 허용)
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      contentSecurityPolicy: { directives: { frameAncestors: ["'none'"] } },
    }),
  );

  // 요청 제한이 프록시가 아닌 실제 클라이언트 IP(req.ip)로 세도록 한다
  app.set('trust proxy', parseTrustProxy(config.get<string>('TRUST_PROXY')));

  // 리프레시 토큰 쿠키를 req.cookies로 읽는다
  app.use(cookieParser());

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
}
