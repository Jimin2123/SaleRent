import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { MEMBER_ROLE_LABEL, type InvitationPreview } from '@/api/members';
import PhoneField from '@/components/form/PhoneField';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import { useAuthStore } from '@/stores/authStore';

// 초대 메일의 링크(/invite#token=...)로 들어오는 화면
// 토큰은 # 뒤에 있어 서버 로그·Referer로 새지 않는다. 주소를 그대로 두어 다시 열어도 쓸 수 있다
function InvitePage() {
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('token') ?? '';
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!token) return;
    api
      .post<InvitationPreview>('/invitation-links/preview', { token })
      .then(({ data }) => setPreview(data))
      .catch((err: unknown) => setLoadError(apiErrorMessage(err, '초대를 확인하지 못했습니다')));
  }, [token]);
  const error = token ? loadError : '초대 링크가 올바르지 않습니다. 메일의 링크를 다시 눌러 주세요';

  return (
    <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-950">직원 초대</h2>
      {error ? (
        <div className="mt-6 space-y-4">
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
          <p className="text-sm text-slate-500">링크가 만료됐다면 초대한 분께 다시 보내 달라고 요청하세요.</p>
        </div>
      ) : !preview ? (
        <p className="mt-6 text-sm text-slate-500">초대를 확인하는 중…</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-600">
            <strong className="text-slate-950">{preview.companyName}</strong>에서 {MEMBER_ROLE_LABEL[preview.role]}
            (으)로 초대했어요.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {new Date(preview.expiresAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}까지 쓸 수
            있는 링크예요
          </p>
          <div className="mt-6">
            {preview.hasAccount ? (
              <AcceptInvitation token={token} preview={preview} />
            ) : (
              <SignupByInvitation token={token} preview={preview} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

interface InvitationProps {
  token: string;
  preview: InvitationPreview;
}

// 계정이 없는 사람: 초대받은 이메일로 가입하고 바로 시작한다
function SignupByInvitation({ token, preview }: InvitationProps) {
  const signIn = useAuthStore((s) => s.signIn);
  const navigate = useNavigate();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const password = String(form.get('password') ?? '');
    const errors: Record<string, string> = {};
    if (!field('name')) errors.name = '이름을 입력하세요';
    if (password.length < 8) errors.password = '비밀번호는 8자 이상이어야 합니다';
    else if (password !== form.get('passwordConfirm')) errors.passwordConfirm = '비밀번호가 일치하지 않습니다';
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post<{ accessToken: string }>('/auth/signup/invitation', {
        token,
        name: field('name'),
        password,
        phone: field('phone') || undefined,
      });
      await signIn(data.accessToken);
      navigate('/', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err, '가입하지 못했습니다. 입력한 내용을 다시 확인하세요'));
    } finally {
      setSubmitting(false);
    }
  };

  const clear = (name: string) => () => setFieldErrors((prev) => ({ ...prev, [name]: '' }));

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate aria-label="초대로 가입" className="space-y-4">
      <TextField label="이메일" name="email" value={preview.inviteeEmail} readOnly />
      <TextField
        label="이름"
        required
        name="name"
        maxLength={50}
        placeholder="홍길동"
        error={fieldErrors.name}
        onChange={clear('name')}
      />
      <TextField
        label="비밀번호"
        required
        type="password"
        name="password"
        maxLength={72}
        autoComplete="new-password"
        placeholder="8자 이상 입력"
        error={fieldErrors.password}
        onChange={clear('password')}
      />
      <TextField
        label="비밀번호 확인"
        required
        type="password"
        name="passwordConfirm"
        maxLength={72}
        autoComplete="new-password"
        placeholder="비밀번호 재입력"
        error={fieldErrors.passwordConfirm}
        onChange={clear('passwordConfirm')}
      />
      <PhoneField label="휴대전화" name="phone" placeholder="010-1234-5678" />
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <Button type="submit" disabled={submitting} className="w-full">
        가입하고 시작하기
      </Button>
    </form>
  );
}

// 계정이 있는 사람: 초대받은 이메일로 로그인한 뒤 수락한다
function AcceptInvitation({ token, preview }: InvitationProps) {
  const { status, user, login, logout, signIn, accessToken } = useAuthStore();
  const navigate = useNavigate();
  const [passwordError, setPasswordError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <p className="text-sm text-slate-500">로그인 상태를 확인하는 중…</p>;

  const accept = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post<{ company: { id: string } }>('/invitation-links/accept', { token });
      // 소속 회사 목록을 다시 받고, 방금 합류한 회사로 들어간다
      await signIn(accessToken!);
      useAuthStore.getState().switchCompany(data.company.id);
      navigate('/', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err, '초대를 수락하지 못했습니다'));
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'authenticated' && user) {
    if (user.email?.toLowerCase() !== preview.inviteeEmail) {
      return (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-red-500">
            지금 {user.email ?? user.name} 계정으로 로그인돼 있어요. 초대받은 {preview.inviteeEmail} 계정으로 로그인해야
            수락할 수 있어요.
          </p>
          <Button variant="outline" className="w-full" onClick={() => void logout()}>
            로그아웃
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{user.name} 님 계정으로 합류해요.</p>
        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}
        <Button className="w-full" disabled={submitting} onClick={() => void accept()}>
          초대 수락하기
        </Button>
      </div>
    );
  }

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password') ?? '');
    if (!password) {
      setPasswordError('비밀번호를 입력하세요');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await login(preview.inviteeEmail, password);
    } catch (err) {
      setError(apiErrorMessage(err, '이메일 또는 비밀번호가 올바르지 않습니다'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleLogin(e)} noValidate aria-label="로그인하고 수락" className="space-y-4">
      <p className="text-sm text-slate-600">이미 가입한 이메일이에요. 로그인하면 초대를 수락할 수 있어요.</p>
      <TextField label="이메일" name="email" value={preview.inviteeEmail} readOnly />
      <TextField
        label="비밀번호"
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="비밀번호 입력"
        error={passwordError}
        onChange={() => setPasswordError('')}
      />
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <Button type="submit" disabled={submitting} className="w-full">
        로그인
      </Button>
      <p className="text-xs text-slate-500">
        소셜 계정으로 가입했다면{' '}
        <Link to="/" className="text-indigo-500 hover:underline">
          첫 화면
        </Link>
        에서 먼저 로그인한 뒤 메일의 링크를 다시 눌러 주세요.
      </p>
    </form>
  );
}

export default InvitePage;
