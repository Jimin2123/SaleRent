import { useEffect, useRef, type FormEvent } from 'react';
import { Link } from 'react-router';

import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
}

function LoginModal({ open, onClose }: LoginModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // 로그인 API 연동 전이라 제출은 막아 둔다
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 text-slate-950 shadow-sm backdrop:bg-slate-950/40"
    >
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold">로그인</h2>
          <p className="mt-1 text-sm text-slate-500">이메일과 비밀번호를 입력하세요.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="-mr-2 flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-950"
          aria-label="닫기"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <TextField label="이메일" type="email" name="email" autoComplete="email" placeholder="admin@example.com" />
        <TextField
          label="비밀번호"
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="비밀번호 입력"
        />
        <div className="flex justify-end">
          <a href="#" className="text-xs text-slate-500 underline-offset-4 hover:underline">
            비밀번호를 잊으셨나요?
          </a>
        </div>
        <Button type="submit" className="w-full">
          로그인
        </Button>
      </form>

      <div className="relative my-6">
        <div className="h-px w-full bg-slate-200" />
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-xs text-slate-500">
          또는 소셜 계정으로 로그인
        </span>
      </div>

      <div className="space-y-2">
        {SOCIAL_PROVIDERS.map((label) => (
          <Button key={label} variant="outline" className="w-full">
            {label}
          </Button>
        ))}
      </div>

      <p className="mt-4 text-center text-sm text-slate-500">
        계정이 없으신가요?{' '}
        <Link to="/terms" onClick={onClose} className="text-indigo-500 underline-offset-4 hover:underline">
          회원가입
        </Link>
      </p>
    </dialog>
  );
}

const SOCIAL_PROVIDERS = ['Google로 로그인', 'Kakao로 로그인', 'Naver로 로그인'];

export default LoginModal;
