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

  it('운영 환경에서 32자 이상 JWT 키는 받는다', () => {
    expect(validate({ NODE_ENV: 'production', JWT_ACCESS_TOKEN_SECRET_KEY: 'x'.repeat(32) })).toBeUndefined();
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
