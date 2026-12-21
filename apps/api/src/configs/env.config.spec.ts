import { envValidationSchema } from './env.config.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_TOKEN_SECRET_KEY: 'change-me',
  JWT_ACCESS_TOKEN_EXPIRATION_TIME: '30m',
  JWT_REFRESH_TOKEN_EXPIRATION_TIME: '7d',
  TOKEN_ISSUER: 'salerent-api',
  TOKEN_AUDIENCE: 'salerent-client',
};

const validate = (env: Record<string, string>) => envValidationSchema.validate({ ...base, ...env }).error;

describe('envValidationSchema', () => {
  it('개발 환경에서는 짧은 JWT 키도 받는다', () => {
    expect(validate({})).toBeUndefined();
  });

  it('운영 환경에서 짧은 JWT 키(change-me)는 거부한다', () => {
    expect(validate({ NODE_ENV: 'production' })?.message).toContain('32자 이상');
  });

  // 운영에서 반드시 지정해야 하는 값
  const prodUrls = {
    WEB_URL: 'https://app.example.com',
    CORS_ORIGINS: 'https://app.example.com',
    NTS_SERVICE_KEY: 'nts-key',
    SMTP_URL: 'smtps://user:pass@smtp.example.com:465',
    MAIL_FROM: 'SaleRent <no-reply@example.com>',
  };
  const prod = { NODE_ENV: 'production', JWT_ACCESS_TOKEN_SECRET_KEY: 'x'.repeat(32), ...prodUrls };

  it('운영 환경에서 32자 이상 JWT 키는 받는다', () => {
    expect(validate(prod)).toBeUndefined();
  });

  it('운영 환경에서 WEB_URL이 없으면 거부한다', () => {
    const { WEB_URL: _url, ...withoutUrl } = prod;
    expect(validate(withoutUrl)?.message).toContain('WEB_URL');
  });

  it('운영 환경에서 NTS_SERVICE_KEY가 없거나 비어 있으면 거부한다', () => {
    const { NTS_SERVICE_KEY: _key, ...withoutKey } = prod;
    expect(validate(withoutKey)?.message).toContain('NTS_SERVICE_KEY');
    expect(validate({ ...prod, NTS_SERVICE_KEY: '' })?.message).toContain('NTS_SERVICE_KEY');
  });

  it('운영 환경에서 WEB_URL은 https여야 한다', () => {
    expect(validate({ ...prod, WEB_URL: 'http://app.example.com' })?.message).toContain('WEB_URL');
  });

  it('운영 환경에서 CORS_ORIGINS가 없거나 비어 있으면 거부한다', () => {
    const { CORS_ORIGINS: _origins, ...withoutOrigins } = prod;
    expect(validate(withoutOrigins)?.message).toContain('CORS_ORIGINS');
    expect(validate({ ...prod, CORS_ORIGINS: '' })?.message).toContain('CORS_ORIGINS');
  });

  it('운영 환경에서 CORS_ORIGINS는 https 출처만 받는다', () => {
    expect(validate({ ...prod, CORS_ORIGINS: 'https://app.example.com, http://app.example.com' })?.message).toContain(
      'https',
    );
    expect(validate({ ...prod, CORS_ORIGINS: 'https://app.example.com, https://admin.example.com' })).toBeUndefined();
  });

  it.each(['https://app.example.com/', 'https://app.example.com/path', 'app.example.com'])(
    'CORS_ORIGINS에 출처가 아닌 값(%j)은 거부한다',
    (value) => {
      expect(validate({ CORS_ORIGINS: value })?.message).toContain('CORS_ORIGINS');
    },
  );

  it('개발 환경에서는 CORS_ORIGINS를 비우거나 http 출처를 쓸 수 있다', () => {
    expect(validate({ CORS_ORIGINS: '' })).toBeUndefined();
    expect(validate({ CORS_ORIGINS: 'http://localhost:5173, http://192.168.0.10:5173' })).toBeUndefined();
  });

  it('개발 환경에서는 NTS_SERVICE_KEY를 비워 둘 수 있고, 상태조회 주소는 기본값을 쓴다', () => {
    const { value, error } = envValidationSchema.validate({ ...base, NTS_SERVICE_KEY: '', NTS_STATUS_URL: '' });
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ NTS_STATUS_URL: 'https://api.odcloud.kr/api/nts-businessman/v1/status' });
  });

  it('개발 환경에서 WEB_URL이 비어 있으면 localhost 기본값을 쓴다', () => {
    const { value } = envValidationSchema.validate({ ...base, WEB_URL: '' });
    expect(value).toMatchObject({ WEB_URL: 'http://localhost:5173' });
  });

  it('구글 OAuth 주소가 비어 있으면 기본값을 쓴다', () => {
    const { value } = envValidationSchema.validate({ ...base, GOOGLE_TOKEN_URL: '' });
    expect(value).toMatchObject({
      GOOGLE_AUTHORIZE_URL: 'https://accounts.google.com/o/oauth2/v2/auth',
      GOOGLE_TOKEN_URL: 'https://oauth2.googleapis.com/token',
      GOOGLE_USERINFO_URL: 'https://openidconnect.googleapis.com/v1/userinfo',
    });
  });

  it('구글 클라이언트 ID가 있으면 시크릿과 콜백 주소도 있어야 한다', () => {
    const callback = 'http://localhost:3000/api/v1/auth/social/google/callback';
    expect(validate({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: '', GOOGLE_CALLBACK_URL: callback })).toBeDefined();
    expect(validate({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' })).toBeDefined();
    expect(
      validate({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_CALLBACK_URL: callback }),
    ).toBeUndefined();
    expect(validate({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })).toBeUndefined();
  });

  it('카카오·네이버도 같은 규칙: 주소 기본값, ID가 있으면 시크릿과 콜백 주소 필요', () => {
    const { value } = envValidationSchema.validate(base);
    expect(value).toMatchObject({
      KAKAO_AUTHORIZE_URL: 'https://kauth.kakao.com/oauth/authorize',
      KAKAO_TOKEN_URL: 'https://kauth.kakao.com/oauth/token',
      KAKAO_USERINFO_URL: 'https://kapi.kakao.com/v2/user/me',
      NAVER_AUTHORIZE_URL: 'https://nid.naver.com/oauth2.0/authorize',
      NAVER_TOKEN_URL: 'https://nid.naver.com/oauth2.0/token',
      NAVER_USERINFO_URL: 'https://openapi.naver.com/v1/nid/me',
    });
    const callback = 'http://localhost:3000/api/v1/auth/social/kakao/callback';
    expect(validate({ KAKAO_CLIENT_ID: 'id', KAKAO_CALLBACK_URL: callback })).toBeDefined();
    expect(
      validate({ KAKAO_CLIENT_ID: 'id', KAKAO_CLIENT_SECRET: 'secret', KAKAO_CALLBACK_URL: callback }),
    ).toBeUndefined();
  });

  it('필수 값이 없으면 거부한다', () => {
    const { error } = envValidationSchema.validate({ ...base, TOKEN_ISSUER: undefined });
    expect(error?.message).toContain('TOKEN_ISSUER');
  });

  it('기간 형식이 틀리면 거부한다', () => {
    expect(validate({ JWT_ACCESS_TOKEN_EXPIRATION_TIME: '30' })).toBeDefined();
  });

  it('TRUST_PROXY=true는 거부한다', () => {
    expect(validate({ TRUST_PROXY: 'true' })?.message).toContain('TRUST_PROXY=true');
  });

  it.each(['', 'false', '1', 'loopback', '10.0.0.0/8, 172.16.0.0/12'])('TRUST_PROXY=%j는 받는다', (value) => {
    expect(validate({ TRUST_PROXY: value })).toBeUndefined();
  });

  it.each(['SMTP_URL', 'MAIL_FROM'])('운영 환경에서 %s가 없거나 비어 있으면 거부한다', (key) => {
    const { [key as keyof typeof prod]: _value, ...without } = prod;
    expect(validate(without)?.message).toContain(key);
    expect(validate({ ...prod, [key]: '' })?.message).toContain(key);
  });

  it('SMTP_URL은 smtp·smtps 주소만 받는다', () => {
    expect(validate({ SMTP_URL: 'https://smtp.example.com' })?.message).toContain('SMTP_URL');
  });

  it('개발 환경에서 메일 설정을 비우면 로컬 메일함(Mailpit)으로 보낸다', () => {
    const { value, error } = envValidationSchema.validate({ ...base, SMTP_URL: '', MAIL_FROM: '' });
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ SMTP_URL: 'smtp://localhost:1025', MAIL_FROM: 'SaleRent <no-reply@salerent.local>' });
  });
});
