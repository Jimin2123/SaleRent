import { useState } from 'react';
import { NavLink } from 'react-router';

function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`relative hidden flex-none flex-col border-r border-slate-200 bg-white transition-[width] duration-200 sm:flex ${
        collapsed ? 'w-16' : 'w-54'
      }`}
    >
      {/* 토글 버튼 — aside 우측 상단에 원형으로 돌출 */}
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className="absolute top-3.5 -right-3 z-10 flex size-6.5 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-slate-950"
        aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={collapsed ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'} />
        </svg>
      </button>

      {/* 네비게이션 */}
      <nav className={`flex-1 space-y-1 overflow-y-auto py-3 ${collapsed ? 'px-2' : 'px-3'}`}>
        <NavLink to="/" end className={navLinkClass(collapsed)} title={collapsed ? '대시보드' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect width="7" height="9" x="3" y="3" rx="1" />
            <rect width="7" height="5" x="14" y="3" rx="1" />
            <rect width="7" height="9" x="14" y="12" rx="1" />
            <rect width="7" height="5" x="3" y="16" rx="1" />
          </svg>
          {!collapsed && <span>대시보드</span>}
        </NavLink>
        <NavLink to="/partners" className={navLinkClass(collapsed)} title={collapsed ? '거래처' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          {!collapsed && <span>거래처</span>}
        </NavLink>
        <NavLink to="/rental-contracts" className={navLinkClass(collapsed)} title={collapsed ? '렌탈 계약' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
            <path d="M14 2v5h6" />
            <path d="M8 13h8" />
            <path d="M8 17h5" />
          </svg>
          {!collapsed && <span>렌탈 계약</span>}
        </NavLink>
        <NavLink to="/sales" className={navLinkClass(collapsed)} title={collapsed ? '판매' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="8" cy="21" r="1" />
            <circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
          </svg>
          {!collapsed && <span>판매</span>}
        </NavLink>
        <NavLink to="/service-requests" className={navLinkClass(collapsed)} title={collapsed ? 'AS' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
          {!collapsed && <span>AS</span>}
        </NavLink>
        <NavLink to="/inspections" className={navLinkClass(collapsed)} title={collapsed ? '정기점검' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 2v4" />
            <path d="M16 2v4" />
            <rect width="18" height="18" x="3" y="4" rx="2" />
            <path d="M3 10h18" />
            <path d="m9 16 2 2 4-4" />
          </svg>
          {!collapsed && <span>정기점검</span>}
        </NavLink>
        <NavLink to="/meter-readings" className={navLinkClass(collapsed)} title={collapsed ? '검침' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m12 14 4-4" />
            <path d="M3.34 19a10 10 0 1 1 17.32 0" />
          </svg>
          {!collapsed && <span>검침</span>}
        </NavLink>
        <NavLink to="/rental-invoices" className={navLinkClass(collapsed)} title={collapsed ? '청구서' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 2v20l3-2 2.5 2 2.5-2 2.5 2 2.5-2 3 2V2l-3 2-2.5-2L12 4 9.5 2 7 4Z" />
            <path d="M8 10h8" />
            <path d="M8 14h5" />
          </svg>
          {!collapsed && <span>청구서</span>}
        </NavLink>
        <NavLink to="/payments" className={navLinkClass(collapsed)} title={collapsed ? '수납' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect width="20" height="12" x="2" y="6" rx="2" />
            <circle cx="12" cy="12" r="2" />
            <path d="M6 12h.01M18 12h.01" />
          </svg>
          {!collapsed && <span>수납</span>}
        </NavLink>
        <NavLink to="/products" className={navLinkClass(collapsed)} title={collapsed ? '품목' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
            <path d="m3.3 7 8.7 5 8.7-5" />
            <path d="M12 22V12" />
          </svg>
          {!collapsed && <span>품목</span>}
        </NavLink>
        <NavLink to="/assets" className={navLinkClass(collapsed)} title={collapsed ? '자산' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9V3h12v6" />
            <rect width="20" height="9" x="2" y="9" rx="2" />
            <path d="M6 14h12v7H6z" />
          </svg>
          {!collapsed && <span>자산</span>}
        </NavLink>
        <NavLink to="/stocks" className={navLinkClass(collapsed)} title={collapsed ? '재고' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 3v18h18" />
            <rect width="4" height="7" x="7" y="10" rx="1" />
            <rect width="4" height="12" x="15" y="5" rx="1" />
          </svg>
          {!collapsed && <span>재고</span>}
        </NavLink>
        <NavLink to="/members" className={navLinkClass(collapsed)} title={collapsed ? '직원' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          {!collapsed && <span>직원</span>}
        </NavLink>
      </nav>

      <div className="h-px w-full flex-none bg-slate-200" />

      {/* 하단 설정 링크 */}
      <div className={`py-3 ${collapsed ? 'px-2' : 'px-3'}`}>
        <NavLink to="/settings" className={navLinkClass(collapsed)} title={collapsed ? '설정' : undefined}>
          <svg
            viewBox="0 0 24 24"
            className="size-4 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          {!collapsed && <span>설정</span>}
        </NavLink>
      </div>
    </aside>
  );
}

function navLinkClass(collapsed: boolean) {
  return ({ isActive }: { isActive: boolean }) =>
    `flex items-center rounded-md py-2.5 text-sm font-medium transition-colors hover:bg-slate-100 hover:text-slate-900 ${
      isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
    } ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'}`;
}

export default Sidebar;
