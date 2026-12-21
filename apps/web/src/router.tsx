import { createBrowserRouter, redirect } from 'react-router';

import RequireAuth from '@/components/auth/RequireAuth';
import AuthLayout from '@/layouts/AuthLayout';
import RootLayout from '@/layouts/RootLayout';
import HomePage from '@/pages/HomePage';
import LoginPage from '@/pages/LoginPage';
import MembersPage from '@/pages/MembersPage';
import NotFoundPage from '@/pages/NotFoundPage';
import PartnerDetailPage from '@/pages/PartnerDetailPage';
import PartnerEditPage from '@/pages/PartnerEditPage';
import PartnerNewPage from '@/pages/PartnerNewPage';
import PartnersPage from '@/pages/PartnersPage';
import RegisterPage from '@/pages/RegisterPage';
import SettingsPage from '@/pages/SettingsPage';
import SocialCallbackPage from '@/pages/SocialCallbackPage';
import TermsPage from '@/pages/TermsPage';

export const router = createBrowserRouter([
  {
    Component: AuthLayout,
    children: [
      { path: '/terms', Component: TermsPage },
      { path: '/register', Component: RegisterPage },
      // 소셜 로그인: api 콜백이 보내는 화면. 처음 보는 계정은 약관 동의 후 가입 정보 입력으로 간다
      { path: '/auth/social/callback', Component: SocialCallbackPage },
      { path: '/signup/social', Component: TermsPage },
    ],
  },
  { path: '/login', Component: LoginPage },
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: HomePage },
      // 로그인이 필요한 화면은 이 아래에 둔다
      {
        Component: RequireAuth,
        children: [
          { path: 'partners', Component: PartnersPage },
          { path: 'partners/new', Component: PartnerNewPage },
          { path: 'partners/:id', Component: PartnerDetailPage },
          { path: 'partners/:id/edit', Component: PartnerEditPage },
          { path: 'members', Component: MembersPage },
          { path: 'settings', Component: SettingsPage },
        ],
      },
      // api가 소셜 계정 연결 후 보내는 주소. 결과(?linked=, ?error=)를 그대로 설정 화면에 넘긴다
      { path: 'settings/accounts', loader: ({ request }) => redirect(`/settings${new URL(request.url).search}`) },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
