import Joi from 'joi';

// "30s", "15m", "12h", "7d" → 초
export function parseDuration(value: string): number {
  const m = /^(\d+)([smhd])$/.exec(value.trim());
  if (!m) throw new Error(`기간 형식이 아닙니다: ${value}`);
  return Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's' | 'm' | 'h' | 'd'];
}

// "a, b" 형태의 환경변수를 목록으로 바꾼다 (빈 값은 제외)
export function parseList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

// 쉼표로 구분한 출처(scheme://host[:port]) 목록인지 검사한다. 경로나 끝의 /가 붙으면 CORS가 일치하지 않는다
// 운영에서는 https만 받는다 (리프레시 쿠키가 Secure라 http에서는 오가지 않음)
export const originListRule: Joi.CustomValidator<string> = (value, helpers) => {
  const isProduction = (helpers.state.ancestors[0] as { NODE_ENV?: string }).NODE_ENV === 'production';
  for (const item of parseList(value)) {
    let url: URL;
    try {
      url = new URL(item);
    } catch {
      return helpers.message({ custom: `{{#label}}의 "${item}"은 주소 형식이 아닙니다` });
    }
    if (url.origin !== item) {
      return helpers.message({ custom: `{{#label}}에는 출처만 씁니다 ("${item}" → "${url.origin}")` });
    }
    if (isProduction && url.protocol !== 'https:') {
      return helpers.message({ custom: `운영에서는 {{#label}}에 https 주소만 씁니다 ("${item}")` });
    }
  }
  return value;
};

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
