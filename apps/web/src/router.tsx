import { createBrowserRouter } from 'react-router';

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
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
