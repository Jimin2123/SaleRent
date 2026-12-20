import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import type { Me } from '@/stores/authStore';

interface UserMenuProps {
  user: Me;
  onLogout: () => void;
}

// 헤더 오른쪽 프로필: 아바타 + 이름·소속을 누르면 로그인 연결·로그아웃 메뉴가 열린다
function UserMenu({ user, onLogout }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // 메뉴 밖을 누르거나 Esc를 누르면 닫는다
  useEffect(() => {
    if (!open) return;
    const handlePointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  // 소속이 없으면(가입 직후 등) 이메일을 대신 보여 준다
  const membership = user.memberships[0];
  const subtitle = membership
    ? `${membership.company.name} · ${ROLE_LABELS[membership.role] ?? membership.role}`
    : user.email;
  const initials = user.name.slice(0, 2).toUpperCase();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-slate-100"
      >
        <span className="flex size-7.5 flex-none items-center justify-center rounded-full bg-indigo-500/10 text-xs font-bold text-indigo-500">
          {initials}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-[13px] leading-tight font-semibold text-slate-950">{user.name}</span>
          {subtitle && <span className="block text-[11px] leading-tight text-slate-500">{subtitle}</span>}
        </span>
      </button>

      <div
        role="menu"
        className={`absolute top-full right-0 z-50 mt-2 min-w-40 rounded-md border border-slate-200 bg-white p-1 shadow-md transition-all duration-150 ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0'
        }`}
      >
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false);
            void navigate('/settings/accounts');
          }}
          className="flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm text-slate-950 hover:bg-slate-100"
        >
          로그인 연결
        </button>
        <div className="-mx-1 my-1 h-px bg-slate-200" />
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false);
            onLogout();
          }}
          className="flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm text-red-600 hover:bg-slate-100"
        >
          로그아웃
        </button>
      </div>
    </div>
  );
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: '대표',
  MANAGER: '관리자',
  STAFF: '직원',
};

export default UserMenu;
