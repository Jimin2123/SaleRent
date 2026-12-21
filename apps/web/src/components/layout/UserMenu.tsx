import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { MEMBER_ROLE_LABEL, type MemberRole } from '@/api/members';
import { useAuthStore, type Me } from '@/stores/authStore';

interface UserMenuProps {
  user: Me;
  onLogout: () => void;
}

// 헤더 오른쪽 프로필: 아바타 + 이름·지금 회사를 누르면 메뉴가 열린다
// 소속 회사가 여럿이면 메뉴에서 회사를 바꾼다
function UserMenu({ user, onLogout }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const companyId = useAuthStore((s) => s.companyId);
  const switchCompany = useAuthStore((s) => s.switchCompany);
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
  const membership = user.memberships.find((m) => m.company.id === companyId);
  const subtitle = membership ? `${membership.company.name} · ${roleLabel(membership.role)}` : user.email;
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
        {user.memberships.length > 1 && (
          <div role="group" aria-label="회사 바꾸기" className="mb-1 border-b border-slate-200 pb-1">
            <p className="px-2 py-1 text-[11px] font-semibold text-slate-500">회사 바꾸기</p>
            {user.memberships.map((m) => (
              <button
                key={m.company.id}
                type="button"
                role="menuitemradio"
                aria-checked={m.company.id === companyId}
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  setOpen(false);
                  if (m.company.id === companyId) return;
                  switchCompany(m.company.id);
                  // 다른 회사의 화면(거래처 상세 등)에 남지 않도록 첫 화면으로 간다
                  navigate('/');
                }}
                className="flex w-full items-center justify-between gap-4 rounded-sm px-2 py-1.5 text-left text-sm whitespace-nowrap text-slate-950 hover:bg-slate-100 aria-checked:font-semibold aria-checked:text-indigo-600"
              >
                <span>{m.company.name}</span>
                <span className="text-xs font-normal text-slate-500">{roleLabel(m.role)}</span>
              </button>
            ))}
          </div>
        )}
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

function roleLabel(role: string) {
  return MEMBER_ROLE_LABEL[role as MemberRole] ?? role;
}

export default UserMenu;
