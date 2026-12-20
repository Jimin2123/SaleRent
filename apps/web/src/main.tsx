import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import '@/index.css';

import { router } from '@/router';
import { useAuthStore } from '@/stores/authStore';

// 새로고침 직후에는 메모리에 토큰이 없으니 리프레시 쿠키로 로그인 상태를 되살린다
void useAuthStore.getState().restore();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
