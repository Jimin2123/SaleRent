import { defineConfig, devices } from '@playwright/test';

import { API_URL } from './e2e/mockApi.ts';

const PORT = 5174;

// api는 띄우지 않고 테스트마다 응답을 가로채 가짜로 돌려준다 (e2e/mockApi.ts)
export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: { VITE_API_URL: API_URL },
    reuseExistingServer: !process.env.CI,
  },
});
