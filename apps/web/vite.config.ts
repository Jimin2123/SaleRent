import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // 빌드에 API 주소가 빠지면 요청이 web 자신에게 가서 조용히 실패하므로 빌드를 멈춘다
  // 리프레시 쿠키가 운영에서 Secure라 https여야 한다. 내 컴퓨터(localhost)에서 빌드를 확인할 때만 http를 허용한다
  if (command === 'build') {
    const apiUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL;
    if (!isAllowedApiUrl(apiUrl)) {
      throw new Error(`빌드에는 https인 VITE_API_URL이 필요합니다 (현재: ${apiUrl || '없음'})`);
    }
  }

  return {
    plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
    resolve: {
      // tsconfig.app.json의 paths(@/*)를 그대로 쓴다
      tsconfigPaths: true,
    },
  };
});

function isAllowedApiUrl(value: string | undefined): boolean {
  if (!value || !URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  if (protocol === 'https:') return true;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
  return protocol === 'http:' && isLocal;
}
