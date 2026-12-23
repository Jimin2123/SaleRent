import { createBrowserRouter, redirect } from 'react-router';

import RequireAuth from '@/components/auth/RequireAuth';
import RequireCompany from '@/components/auth/RequireCompany';
import AuthLayout from '@/layouts/AuthLayout';
import RootLayout from '@/layouts/RootLayout';
import AssetDetailPage from '@/pages/AssetDetailPage';
import AssetEditPage from '@/pages/AssetEditPage';
import AssetNewPage from '@/pages/AssetNewPage';
import AssetsPage from '@/pages/AssetsPage';
import HomePage from '@/pages/HomePage';
import InspectionsPage from '@/pages/InspectionsPage';
import InvitePage from '@/pages/InvitePage';
import LoginPage from '@/pages/LoginPage';
import MembersPage from '@/pages/MembersPage';
import MeterReadingsPage from '@/pages/MeterReadingsPage';
import NotFoundPage from '@/pages/NotFoundPage';
import PartnerDetailPage from '@/pages/PartnerDetailPage';
import PartnerEditPage from '@/pages/PartnerEditPage';
import PartnerNewPage from '@/pages/PartnerNewPage';
import PartnersPage from '@/pages/PartnersPage';
import PaymentNewPage from '@/pages/PaymentNewPage';
import PaymentsPage from '@/pages/PaymentsPage';
import ProductCategoriesPage from '@/pages/ProductCategoriesPage';
import ProductEditPage from '@/pages/ProductEditPage';
import ProductNewPage from '@/pages/ProductNewPage';
import ProductsPage from '@/pages/ProductsPage';
import RegisterPage from '@/pages/RegisterPage';
import RentalContractDetailPage from '@/pages/RentalContractDetailPage';
import RentalContractEditPage from '@/pages/RentalContractEditPage';
import RentalContractNewPage from '@/pages/RentalContractNewPage';
import RentalContractsPage from '@/pages/RentalContractsPage';
import RentalInvoiceDetailPage from '@/pages/RentalInvoiceDetailPage';
import RentalInvoicesPage from '@/pages/RentalInvoicesPage';
import SaleDetailPage from '@/pages/SaleDetailPage';
import SaleNewPage from '@/pages/SaleNewPage';
import SalesPage from '@/pages/SalesPage';
import ServiceRequestDetailPage from '@/pages/ServiceRequestDetailPage';
import ServiceRequestEditPage from '@/pages/ServiceRequestEditPage';
import ServiceRequestNewPage from '@/pages/ServiceRequestNewPage';
import ServiceRequestsPage from '@/pages/ServiceRequestsPage';
import SettingsPage from '@/pages/SettingsPage';
import SocialCallbackPage from '@/pages/SocialCallbackPage';
import StockDetailPage from '@/pages/StockDetailPage';
import StocksPage from '@/pages/StocksPage';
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
      // 직원 초대 메일의 링크. 토큰은 주소의 # 뒤에 있다
      { path: '/invite', Component: InvitePage },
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
          // 회사 데이터 화면. 재직 중인 회사가 없으면 안내만 보인다 (설정은 계정 화면이라 뺀다)
          {
            Component: RequireCompany,
            children: [
              { path: 'partners', Component: PartnersPage },
              { path: 'partners/new', Component: PartnerNewPage },
              { path: 'partners/:id', Component: PartnerDetailPage },
              { path: 'partners/:id/edit', Component: PartnerEditPage },
              { path: 'rental-contracts', Component: RentalContractsPage },
              { path: 'rental-contracts/new', Component: RentalContractNewPage },
              { path: 'rental-contracts/:id', Component: RentalContractDetailPage },
              { path: 'rental-contracts/:id/edit', Component: RentalContractEditPage },
              { path: 'sales', Component: SalesPage },
              { path: 'sales/new', Component: SaleNewPage },
              { path: 'sales/:id', Component: SaleDetailPage },
              { path: 'service-requests', Component: ServiceRequestsPage },
              { path: 'service-requests/new', Component: ServiceRequestNewPage },
              { path: 'service-requests/:id', Component: ServiceRequestDetailPage },
              { path: 'service-requests/:id/edit', Component: ServiceRequestEditPage },
              { path: 'inspections', Component: InspectionsPage },
              { path: 'meter-readings', Component: MeterReadingsPage },
              { path: 'rental-invoices', Component: RentalInvoicesPage },
              { path: 'rental-invoices/:partnerId', Component: RentalInvoiceDetailPage },
              { path: 'payments', Component: PaymentsPage },
              { path: 'payments/new', Component: PaymentNewPage },
              { path: 'products', Component: ProductsPage },
              { path: 'products/new', Component: ProductNewPage },
              { path: 'products/categories', Component: ProductCategoriesPage },
              { path: 'products/:id/edit', Component: ProductEditPage },
              { path: 'assets', Component: AssetsPage },
              { path: 'assets/new', Component: AssetNewPage },
              { path: 'assets/:id', Component: AssetDetailPage },
              { path: 'assets/:id/edit', Component: AssetEditPage },
              { path: 'stocks', Component: StocksPage },
              { path: 'stocks/:productId', Component: StockDetailPage },
              { path: 'members', Component: MembersPage },
            ],
          },
          { path: 'settings', Component: SettingsPage },
        ],
      },
      // api가 소셜 계정 연결 후 보내는 주소. 결과(?linked=, ?error=)를 그대로 설정 화면에 넘긴다
      { path: 'settings/accounts', loader: ({ request }) => redirect(`/settings${new URL(request.url).search}`) },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
