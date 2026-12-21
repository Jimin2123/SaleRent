import { isAxiosError } from 'axios';
import { useEffect, useState, type FormEvent } from 'react';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { INVITABLE_ROLES, MEMBER_ROLE_LABEL, type Invitation } from '@/api/members';
import TextField from '@/components/form/TextField';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import TextButton from '@/components/ui/TextButton';

// 초대 탭 (매니저 이상). 초대하면 받은 사람에게 7일 동안 쓸 수 있는 링크가 메일로 간다
function InvitationsPanel() {
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [version, setVersion] = useState(0);
  // 이메일 칸 아래 오류(형식·중복), 그 밖의 오류와 안내는 표 위에 보여 준다
  const [emailError, setEmailError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get<Invitation[]>('/invitations')
      .then(({ data }) => {
        if (!ignore) setInvitations(data);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(apiErrorMessage(err, '초대 목록을 불러오지 못했습니다'));
      });
    return () => {
      ignore = true;
    };
  }, [version]);

  const run = async (send: () => Promise<unknown>, done: string, fallback: string) => {
    setError('');
    setNotice('');
    try {
      await send();
      setNotice(done);
      setVersion((v) => v + 1);
      return true;
    } catch (err) {
      setError(apiErrorMessage(err, fallback));
      return false;
    }
  };

  const handleInvite = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    const email = String(form.get('email') ?? '').trim();
    if (!EMAIL_PATTERN.test(email)) {
      setEmailError(email ? '이메일 형식이 올바르지 않습니다' : '초대할 이메일을 입력하세요');
      formElement.querySelector<HTMLInputElement>('[name="email"]')?.focus();
      return;
    }
    setEmailError('');
    setError('');
    setNotice('');
    setSending(true);
    try {
      await api.post('/invitations', { email, role: form.get('role') });
      setNotice(`${email}로 초대 메일을 보냈어요`);
      formElement.reset();
      setVersion((v) => v + 1);
    } catch (err) {
      // 이미 소속됐거나 대기 중인 초대가 있는 이메일은 칸 아래에 보여 준다
      const message = apiErrorMessage(err, '초대하지 못했습니다');
      if (isAxiosError(err) && err.response?.status === 409) setEmailError(message);
      else setError(message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card title="직원 초대">
        {/* 이메일 칸 아래 오류가 생겨도 역할·버튼이 입력 칸 높이에 맞도록 위쪽으로 정렬한다 */}
        <form
          onSubmit={(e) => void handleInvite(e)}
          noValidate
          aria-label="직원 초대"
          className="grid grid-cols-[1fr_auto_auto] items-start gap-3"
        >
          <TextField
            label="이메일"
            type="email"
            name="email"
            placeholder="staff@example.com"
            maxLength={255}
            error={emailError}
            onChange={() => setEmailError('')}
          />
          <label className="block space-y-2">
            <span className="block text-sm leading-none font-medium text-slate-950">역할</span>
            <select
              name="role"
              defaultValue="STAFF"
              className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950"
            >
              {INVITABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {MEMBER_ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </label>
          {/* 라벨 높이(글자 14px + 간격 8px)만큼 내려 입력 칸과 줄을 맞춘다 */}
          <div className="pt-5.5">
            <Button type="submit" disabled={sending}>
              {sending ? '보내는 중…' : '초대 메일 보내기'}
            </Button>
          </div>
        </form>
      </Card>

      {notice && (
        <p role="status" className="text-sm text-emerald-600">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      <Card title="보낸 초대" flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">이메일</th>
                <th className="px-4 py-3">역할</th>
                <th className="px-4 py-3">상태</th>
                <th className="px-4 py-3">보낸 사람</th>
                <th className="px-4 py-3">링크 만료</th>
                <th className="px-4 py-3">
                  <span className="sr-only">관리</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {!invitations ? (
                <EmptyRow text="불러오는 중…" />
              ) : invitations.length === 0 ? (
                <EmptyRow text="대기 중인 초대가 없습니다" />
              ) : (
                invitations.map((inv) => (
                  <tr key={inv.id} className="border-b border-slate-100 text-slate-950 last:border-0">
                    <td className="px-4 py-3 font-medium">{inv.inviteeEmail}</td>
                    <td className="px-4 py-3">{MEMBER_ROLE_LABEL[inv.role]}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                          inv.status === 'EXPIRED' ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        {inv.status === 'EXPIRED' ? '만료' : '대기'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{inv.invitedBy.name}</td>
                    <td className="px-4 py-3 text-slate-500">{new Date(inv.expiresAt).toLocaleDateString('ko-KR')}</td>
                    <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">
                      <TextButton
                        onClick={() =>
                          void run(
                            () => api.post(`/invitations/${inv.id}/resend`),
                            `${inv.inviteeEmail}로 초대 메일을 다시 보냈어요`,
                            '초대 메일을 다시 보내지 못했습니다',
                          )
                        }
                        aria-label={`${inv.inviteeEmail} 다시 보내기`}
                      >
                        다시 보내기
                      </TextButton>
                      <TextButton
                        onClick={() =>
                          window.confirm(`${inv.inviteeEmail} 초대를 취소할까요? 보낸 링크는 더 쓸 수 없어요`) &&
                          void run(
                            () => api.post(`/invitations/${inv.id}/cancel`),
                            '초대를 취소했어요',
                            '초대를 취소하지 못했습니다',
                          )
                        }
                        aria-label={`${inv.inviteeEmail} 초대 취소`}
                      >
                        취소
                      </TextButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// 브라우저 기본 검사와 같은 수준으로만 본다. 정확한 검사는 API가 한다
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function EmptyRow({ text }: { text: string }) {
  return (
    <tr>
      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
        {text}
      </td>
    </tr>
  );
}

export default InvitationsPanel;
