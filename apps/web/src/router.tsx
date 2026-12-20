import { createBrowserRouter } from 'react-router';

import RequireAuth from '@/components/auth/RequireAuth';
import AuthLayout from '@/layouts/AuthLayout';
import RootLayout from '@/layouts/RootLayout';
import HomePage from '@/pages/HomePage';
import NotFoundPage from '@/pages/NotFoundPage';
import RegisterPage from '@/pages/RegisterPage';
import TermsPage from '@/pages/TermsPage';

export const router = createBrowserRouter([
  {
    Component: AuthLayout,
    children: [
      { path: '/terms', Component: TermsPage },
      { path: '/register', Component: RegisterPage },
    ],
  },
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: HomePage },
      // 로그인이 필요한 화면은 이 아래에 둔다
      { Component: RequireAuth, children: [] },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
