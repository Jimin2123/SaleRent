import Joi from 'joi';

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

  CORS_ORIGINS: Joi.string().allow(''),
  // true는 X-Forwarded-For를 무조건 믿어서 요청 제한을 우회할 수 있으므로 받지 않는다
  TRUST_PROXY: Joi.string()
    .allow('')
    .invalid('true')
    .messages({ 'any.invalid': 'TRUST_PROXY=true는 쓸 수 없습니다. 프록시 개수(예: 1)나 주소 목록을 쓰세요' }),
  SWAGGER_ENABLED: Joi.string().valid('true', 'false', ''),

  APP_KEY: Joi.string().allow(''),
  APP_SECRET: Joi.string().allow(''),
  SERVICE_ID: Joi.string().allow(''),
});
