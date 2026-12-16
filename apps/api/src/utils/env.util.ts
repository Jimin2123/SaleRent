import Joi from 'joi';

// "30s", "15m", "12h", "7d" → 초
export function parseDuration(value: string): number {
  const m = /^(\d+)([smhd])$/.exec(value.trim());
  if (!m) throw new Error(`기간 형식이 아닙니다: ${value}`);
  return Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's' | 'm' | 'h' | 'd'];
}

// 소셜 로그인 제공자 하나의 환경변수 검증 규칙
// CLIENT_ID를 비우면 그 제공자는 꺼지고, 넣으면 시크릿과 콜백 주소도 있어야 한다. 제공자 주소는 비우면 기본값
export function oauthProviderEnv(
  prefix: string,
  defaults: { authorize: string; token: string; userinfo: string },
): Record<string, Joi.Schema> {
  const whenEnabled = (then: Joi.Schema) =>
    // oxlint-disable-next-line unicorn/no-thenable -- Joi 조건문 문법
    ({ is: Joi.string().min(1).required(), then });
  return {
    [`${prefix}_CLIENT_ID`]: Joi.string().allow(''),
    [`${prefix}_CLIENT_SECRET`]: Joi.string()
      .allow('')
      .when(`${prefix}_CLIENT_ID`, whenEnabled(Joi.string().invalid('').required())),
    [`${prefix}_CALLBACK_URL`]: Joi.string()
      .allow('')
      .when(`${prefix}_CLIENT_ID`, whenEnabled(Joi.string().uri().required())),
    [`${prefix}_AUTHORIZE_URL`]: Joi.string().empty('').uri().default(defaults.authorize),
    [`${prefix}_TOKEN_URL`]: Joi.string().empty('').uri().default(defaults.token),
    [`${prefix}_USERINFO_URL`]: Joi.string().empty('').uri().default(defaults.userinfo),
  };
}
