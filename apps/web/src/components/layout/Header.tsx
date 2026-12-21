import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import logo from '@/assets/logo.png';
import LoginModal from '@/components/auth/LoginModal';
import HeaderSearch from '@/components/layout/HeaderSearch';
import UserMenu from '@/components/layout/UserMenu';
import { LANDING_NAV } from '@/content/landing';
import { useAuthStore } from '@/stores/authStore';

function Header() {
  const [loginOpen, setLoginOpen] = useState(false);
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const location = useLocation();
  const navigate = useNavigate();
  // 보호 경로에서 쫓겨나 왔거나(RequireAuth) 소셜 로그인이 실패해 왔으면 로그인 모달을 바로 띄운다
  const { from: redirectTo, socialError } = (location.state as { from?: string; socialError?: string } | null) ?? {};
  const showLogin = status === 'guest' && (loginOpen || Boolean(redirectTo) || Boolean(socialError));

  // 로그인 전에는 앱 메뉴(사이드바·검색·알림) 대신 소개 화면 링크와 시작 버튼을 둔다
  const isMember = status === 'authenticated';

  const closeLogin = () => {
    setLoginOpen(false);
    // 로그인에 성공해 닫힐 때는 모달이 원래 경로로 보내는 중이라 건드리지 않는다
    // (늦게 오는 dialog close 이벤트가 그 이동을 첫 화면으로 되돌리지 않게)
    if (location.state && status === 'guest') navigate('.', { replace: true, state: null });
  };

  return (
    <header className="flex h-14 flex-none items-center gap-3 border-b border-slate-200 bg-white px-2 sm:h-15.5 sm:gap-4 sm:px-4">
      {/* 햄버거 버튼 — 모바일 전용 */}
      {isMember && (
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
      )}

      {/* 로고 */}
      <Link to="/" className="flex flex-none items-center gap-1" aria-label="첫 화면으로">
        <img src={logo} alt="" className="size-11.5" />
        <span className="text-[17px] font-bold text-slate-950">SaleRent</span>
      </Link>

      {/* 구분선 — 태블릿·데스크톱 */}
      <div className="hidden h-5 w-px bg-slate-200 sm:block" />

      {/* 검색, 로그인 전에는 소개 화면 섹션 링크 (첫 화면에서만, 데스크톱) */}
      {isMember ? (
        <HeaderSearch />
      ) : (
        location.pathname === '/' && (
          <nav className="hidden items-center gap-1 md:flex" aria-label="소개 화면">
            {LANDING_NAV.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              >
                {label}
              </a>
            ))}
          </nav>
        )
      )}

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
      {isMember && (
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
      )}

      {/* 구분선 — 태블릿·데스크톱 */}
      <div className="hidden h-5 w-px bg-slate-200 sm:block" />

      {/* 로그인 상태 — 확인 중(loading)에는 버튼이 깜빡이지 않게 비워 둔다 */}
      {status === 'authenticated' && user && <UserMenu user={user} onLogout={logout} />}
      {status === 'guest' && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLoginOpen(true)}
            className="h-9 rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-950 hover:bg-slate-100 sm:px-4"
          >
            로그인
          </button>
          <Link
            to="/terms"
            className="hidden h-9 items-center rounded-md bg-indigo-500 px-4 text-sm font-semibold text-white hover:bg-indigo-600 sm:flex"
          >
            시작하기
          </Link>
        </div>
      )}

      <LoginModal open={showLogin} onClose={closeLogin} redirectTo={redirectTo} socialError={socialError} />
    </header>
  );
}

export default Header;
