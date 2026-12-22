import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // 테스트 하나가 API를 열 번 넘게 부르기도 해서, CI 서버가 잠깐 느려지면 기본 5초를 넘긴다
    testTimeout: 20_000,
    // 앱 모듈을 불러오기 전에 넣어야 .env 값보다 우선한다 (ConfigModule은 불러올 때 .env를 읽고 검증한 값을 먼저 쓴다)
    // 테스트는 요청마다 X-Forwarded-For로 IP를 바꿔 요청 제한 카운터가 섞이지 않게 한다
    // 국세청 키는 비워 사업자 상태조회를 건너뛴다. 테스트는 가짜 사업자번호를 쓰고, 결과가 로컬 .env나 외부 API에 따라 달라지면 안 된다
    env: { TRUST_PROXY: 'loopback', NTS_SERVICE_KEY: '' },
  },
});
