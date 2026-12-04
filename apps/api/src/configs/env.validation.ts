import Joi from 'joi';

// 서버 시작 시 환경 변수 검사. 여기 없는 변수는 그대로 통과한다
export const envValidationSchema = Joi.object({
  DATABASE_URL: Joi.string().required(),
  // HS256 서명 키. 운영에서는 `openssl rand -base64 48` 같은 무작위 값을 쓴다
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  // Refresh Token 쿠키의 Secure 속성. 운영에서는 반드시 true (NFR-05, NFR-06)
  COOKIE_SECURE: Joi.boolean().default(true),
  // 로그인 API의 IP당 분당 요청 수 (NFR-03)
  LOGIN_RATE_LIMIT_PER_MIN: Joi.number().integer().min(1).default(20),
  // 쿠키를 주고받을 웹 주소 (CORS). 쉼표로 여러 개
  WEB_ORIGIN: Joi.string().default('http://localhost:5173'),
});
