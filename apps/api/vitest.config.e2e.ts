import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // 앱 모듈을 불러오기 전에 넣어야 .env 값보다 우선한다 (ConfigModule은 불러올 때 .env를 읽고 검증한 값을 먼저 쓴다)
    // 테스트는 요청마다 X-Forwarded-For로 IP를 바꿔 요청 제한 카운터가 섞이지 않게 한다
    env: { TRUST_PROXY: 'loopback' },
  },
});
