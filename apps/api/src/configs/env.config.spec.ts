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

  // 운영에서 반드시 지정해야 하는 주소
  const prodUrls = { API_URL: 'https://api.example.com', WEB_URL: 'https://app.example.com' };

  it('운영 환경에서 32자 이상 JWT 키는 받는다', () => {
    expect(
      validate({ NODE_ENV: 'production', JWT_ACCESS_TOKEN_SECRET_KEY: 'x'.repeat(32), ...prodUrls }),
    ).toBeUndefined();
  });

  it('운영 환경에서 API_URL·WEB_URL이 없으면 거부한다', () => {
    expect(validate({ NODE_ENV: 'production', JWT_ACCESS_TOKEN_SECRET_KEY: 'x'.repeat(32) })?.message).toContain(
      'API_URL',
    );
  });

  it('개발 환경에서 API_URL·WEB_URL이 비어 있으면 localhost 기본값을 쓴다', () => {
    const { value } = envValidationSchema.validate({ ...base, API_URL: '', WEB_URL: '' });
    expect(value).toMatchObject({ API_URL: 'http://localhost:3000', WEB_URL: 'http://localhost:5173' });
  });

  it('구글 클라이언트 ID가 있으면 시크릿도 있어야 한다', () => {
    expect(validate({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: '' })).toBeDefined();
    expect(validate({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' })).toBeUndefined();
    expect(validate({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })).toBeUndefined();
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
});
