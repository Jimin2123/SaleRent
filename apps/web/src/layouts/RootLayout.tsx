import { Outlet } from 'react-router';

import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import Sidebar from '@/components/layout/Sidebar';
import { useAuthStore } from '@/stores/authStore';

function RootLayout() {
  // 로그인 전에는 사이드바에 누를 메뉴가 없어서 숨기고, 본문(소개 화면)을 여백 없이 꽉 채운다
  const isMember = useAuthStore((s) => s.status === 'authenticated');

  return (
    <div className="mx-auto flex h-dvh w-full max-w-360 flex-col overflow-hidden border-x border-slate-200">
      <Header />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {isMember && <Sidebar />}

        <main className={`min-w-0 flex-1 overflow-auto scroll-smooth ${isMember ? 'p-6' : ''}`}>
          <Outlet />
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default RootLayout;
