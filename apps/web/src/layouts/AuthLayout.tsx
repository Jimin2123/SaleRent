import { Link, Outlet } from 'react-router';

import logo from '@/assets/logo.png';

function AuthLayout() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-white px-4 py-10">
      <div className="flex w-full flex-col items-center">
        <Link to="/" className="mb-8 flex items-center justify-center gap-1">
          <img src={logo} alt="" className="size-11.5" />
          <span className="text-2xl font-bold text-slate-950">SaleRent</span>
        </Link>
        <Outlet />
      </div>
    </div>
  );
}

export default AuthLayout;
