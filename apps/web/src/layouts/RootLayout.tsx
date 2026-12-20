import { Outlet } from 'react-router';

import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import Sidebar from '@/components/layout/Sidebar';

function RootLayout() {
  return (
    <div className="mx-auto flex h-dvh w-full max-w-360 flex-col overflow-hidden border-x border-slate-200">
      <Header />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <Sidebar />

        <main className="min-w-0 flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default RootLayout;
