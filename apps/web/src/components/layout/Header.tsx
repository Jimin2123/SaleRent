import { useState } from 'react';
import { Link } from 'react-router';

import logo from '@/assets/logo.png';
import LoginModal from '@/components/auth/LoginModal';
import HeaderSearch from '@/components/layout/HeaderSearch';

function Header() {
  const [loginOpen, setLoginOpen] = useState(false);

  return (
    <header className="flex h-14 flex-none items-center gap-3 border-b border-slate-200 bg-white px-2 sm:h-15.5 sm:gap-4 sm:px-4">
      {/* 햄버거 버튼 — 모바일 전용 */}
      <button
        type="button"
        className="flex size-10 items-center justify-center rounded-md text-slate-950 hover:bg-slate-100 sm:hidden"
        aria-label="메뉴 열기"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* 로고 */}
      <Link to="/" className="flex flex-none items-center gap-1" aria-label="첫 화면으로">
        <img src={logo} alt="" className="size-11.5" />
        <span className="text-[17px] font-bold text-slate-950">SaleRent</span>
      </Link>

      {/* 구분선 — 태블릿·데스크톱 */}
      <div className="hidden h-5 w-px bg-slate-200 sm:block" />

      {/* 검색 */}
      <HeaderSearch />

      <div className="flex-1" />

      {/* 테마 토글 */}
      <button
        type="button"
        className="flex size-10 items-center justify-center rounded-md text-slate-950 hover:bg-slate-100"
        aria-label="테마 전환"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      </button>

      {/* 알림벨 */}
      <button
        type="button"
        className="flex size-10 items-center justify-center rounded-md text-slate-950 hover:bg-slate-100"
        aria-label="알림"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      </button>

      {/* 구분선 — 태블릿·데스크톱 */}
      <div className="hidden h-5 w-px bg-slate-200 sm:block" />

      {/* 로그인 */}
      <button
        type="button"
        onClick={() => setLoginOpen(true)}
        className="h-9 rounded-md bg-indigo-500 px-4 text-sm font-semibold text-white hover:bg-indigo-600"
      >
        로그인
      </button>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </header>
  );
}

export default Header;
