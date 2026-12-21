import Joi from 'joi';

import { oauthProviderEnv, originListRule } from '../utils/env.util.js';

// parseDuration이 읽는 형식: 숫자 + s/m/h/d
const duration = Joi.string()
  .pattern(/^\d+[smhd]$/)
  .messages({ 'string.pattern.base': '{{#label}}은 숫자 + s/m/h/d 형식이어야 합니다 (예: 30m, 7d)' });

// 앱이 시작할 때 환경변수를 검사한다. 틀린 값이 있으면 앱이 뜨지 않는다
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test'),
  PORT: Joi.number().port().default(3000),

  DATABASE_URL: Joi.string().required(),
  REDIS_URL: Joi.string().required(),
  REDIS_PASSWORD: Joi.string().allow(''),

  // 운영에서는 짧거나 예시 값(change-me)인 키로 뜨지 않게 32자 이상을 요구한다
  JWT_ACCESS_TOKEN_SECRET_KEY: Joi.string()
    .required()
    .when('NODE_ENV', {
      is: 'production',
      // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
      then: Joi.string().min(32).messages({
        'string.min': '운영에서는 {{#label}}이 {{#limit}}자 이상이어야 합니다 (openssl rand -base64 48)',
      }),
    }),
  JWT_ACCESS_TOKEN_EXPIRATION_TIME: duration.required(),
  JWT_REFRESH_TOKEN_EXPIRATION_TIME: duration.required(),
  TOKEN_ISSUER: Joi.string().required(),
  TOKEN_AUDIENCE: Joi.string().required(),

  // 리프레시 쿠키(SameSite=Strict)는 같은 사이트에서만 오가므로 web과 api는 app.x / api.x처럼 같은 도메인 아래에 둔다
  // 운영에서 비우면 모든 웹 요청이 CORS로 막히므로 반드시 지정한다
  CORS_ORIGINS: Joi.string()
    .allow('')
    .custom(originListRule)
    .when('NODE_ENV', {
      is: 'production',
      // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
      then: Joi.string().invalid('').required(),
    }),
  // true는 X-Forwarded-For를 무조건 믿어서 요청 제한을 우회할 수 있으므로 받지 않는다
  TRUST_PROXY: Joi.string()
    .allow('')
    .invalid('true')
    .messages({ 'any.invalid': 'TRUST_PROXY=true는 쓸 수 없습니다. 프록시 개수(예: 1)나 주소 목록을 쓰세요' }),
  SWAGGER_ENABLED: Joi.string().valid('true', 'false', ''),

  // 소셜 로그인 뒤 돌려보낼 웹 주소. 운영에서는 localhost 기본값으로 뜨지 않게 반드시 지정한다
  WEB_URL: Joi.string()
    .empty('')
    .uri()
    .when('NODE_ENV', {
      is: 'production',
      // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
      then: Joi.string().uri({ scheme: 'https' }).required(),
      otherwise: Joi.optional().default('http://localhost:5173'),
    }),
  // 소셜 로그인 제공자. {PREFIX}_CLIENT_ID를 비우면 그 제공자는 꺼진다
  // 콜백 주소: {API 주소}/api/v1/auth/social/{google|kakao|naver}/callback (제공자 콘솔에 등록한 값과 같아야 함)
  // 구글 주소 기본값: https://accounts.google.com/.well-known/openid-configuration
  ...oauthProviderEnv('GOOGLE', {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    userinfo: 'https://openidconnect.googleapis.com/v1/userinfo',
  }),
  // 카카오 주소 기본값: https://developers.kakao.com/docs/ko/kakaologin/rest-api
  ...oauthProviderEnv('KAKAO', {
    authorize: 'https://kauth.kakao.com/oauth/authorize',
    token: 'https://kauth.kakao.com/oauth/token',
    userinfo: 'https://kapi.kakao.com/v2/user/me',
  }),
  // 네이버 주소 기본값: https://developers.naver.com/docs/login/api/api.md
  ...oauthProviderEnv('NAVER', {
    authorize: 'https://nid.naver.com/oauth2.0/authorize',
    token: 'https://nid.naver.com/oauth2.0/token',
    userinfo: 'https://openapi.naver.com/v1/nid/me',
  }),

  // 국세청 사업자 상태조회 (공공데이터포털 15081808). 서비스키는 디코딩 키를 넣는다
  // 운영에서는 반드시 지정하고, 개발·테스트에서 비우면 상태조회를 건너뛴다
  NTS_SERVICE_KEY: Joi.string()
    .allow('')
    .when('NODE_ENV', {
      is: 'production',
      // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
      then: Joi.string().invalid('').required(),
    }),
  // 상태조회 주소 기본값: https://www.data.go.kr/data/15081808/openapi.do
  NTS_STATUS_URL: Joi.string().empty('').uri().default('https://api.odcloud.kr/api/nts-businessman/v1/status'),

  // 메일 발송 SMTP 서버 (예: smtps://user:pass@smtp.example.com:465). 운영에서는 반드시 지정한다
  // 개발 환경에서 비우면 docker compose의 로컬 메일함(Mailpit)으로 보낸다
  SMTP_URL: Joi.string()
    .empty('')
    .uri({ scheme: ['smtp', 'smtps'] })
    .when('NODE_ENV', {
      is: 'production',
      // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
      then: Joi.required(),
      otherwise: Joi.optional().default('smtp://localhost:1025'),
    }),
  // 보내는 사람 (예: SaleRent <no-reply@example.com>). 운영에서는 실제 발송 도메인 주소로 반드시 지정한다
  MAIL_FROM: Joi.string()
    .empty('')
    .when('NODE_ENV', {
      is: 'production',
      // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
      then: Joi.required(),
      otherwise: Joi.optional().default('SaleRent <no-reply@salerent.local>'),
    }),

  APP_KEY: Joi.string().allow(''),
  APP_SECRET: Joi.string().allow(''),
  SERVICE_ID: Joi.string().allow(''),
});
