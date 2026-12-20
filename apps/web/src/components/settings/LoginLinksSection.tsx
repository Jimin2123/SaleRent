import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { apiErrorMessage } from '@/api/error';
import { SOCIAL_LINK_ERRORS, SOCIAL_PROVIDERS, socialProviderLabel, type SocialProviderId } from '@/api/social';
import Button from '@/components/ui/Button';

// GET /auth/me/accounts 응답 항목. provider는 LOCAL·GOOGLE·KAKAO·NAVER
interface LoginMethod {
  provider: string;
  linkedAt: string;
  lastLoginAt: string | null;
}

// 설정 화면의 로그인 수단(이메일·소셜) 연결·해제 섹션
// api가 연결을 마치면 /settings/accounts?linked=제공자 또는 ?error=코드 로 보내고, 그 주소는 /settings로 넘어온다
function LoginLinksSection() {
  const [params, setParams] = useSearchParams();
  const [methods, setMethods] = useState<LoginMethod[] | null>(null);
  const [message, setMessage] = useState(() => linkResultMessage(params));
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .get<LoginMethod[]>('/auth/me/accounts')
      .then(({ data }) => setMethods(data))
      .catch((err: unknown) =>
        setMessage({ text: apiErrorMessage(err, '연결 목록을 불러오지 못했습니다'), error: true }),
      );
  }, []);

  useEffect(load, [load]);

  // 연결 결과는 한 번만 보여 주고 주소에서 지운다 (새로고침해도 다시 뜨지 않게)
  useEffect(() => {
    if (params.has('linked') || params.has('error')) setParams({}, { replace: true });
  }, [params, setParams]);

  // 연결은 api가 로그인 확인 후 제공자 주소를 주고, 브라우저가 그 주소로 이동해서 진행한다
  const link = async (provider: SocialProviderId) => {
    setBusy(true);
    try {
      const { data } = await api.post<{ url: string }>(`/auth/social/${provider}/link`);
      window.location.assign(data.url);
    } catch (err) {
      setMessage({ text: apiErrorMessage(err, '계정 연결을 시작하지 못했습니다'), error: true });
      setBusy(false);
    }
  };

  const unlink = async (provider: SocialProviderId) => {
    if (!window.confirm(`${socialProviderLabel(provider)} 연결을 해제할까요?`)) return;
    setBusy(true);
    try {
      await api.delete(`/auth/social/${provider}/link`);
      setMessage({ text: `${socialProviderLabel(provider)} 연결을 해제했습니다`, error: false });
      load();
    } catch (err) {
      setMessage({ text: apiErrorMessage(err, '연결을 해제하지 못했습니다'), error: true });
    } finally {
      setBusy(false);
    }
  };

  const local = methods?.find((m) => m.provider === 'LOCAL');
  // 마지막 남은 로그인 수단은 해제할 수 없다 (api도 막는다)
  const isLast = methods?.length === 1;

  return (
    <section>
      <h2 className="text-base font-semibold text-slate-950">로그인 연결</h2>
      <p className="mt-1 text-sm text-slate-500">
        소셜 계정을 연결해 두면 그 계정으로도 로그인할 수 있습니다. 이메일이 같아도 자동으로 연결되지 않습니다.
      </p>

      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`mt-4 text-sm ${message.error ? 'text-red-500' : 'text-indigo-600'}`}
        >
          {message.text}
        </p>
      )}

      {methods && (
        <ul className="mt-6 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {local && (
            <MethodRow label="이메일·비밀번호" method={local}>
              <span className="text-sm text-slate-500">기본 로그인</span>
            </MethodRow>
          )}
          {SOCIAL_PROVIDERS.map(({ id, label }) => {
            const method = methods.find((m) => m.provider === id.toUpperCase());
            return (
              <MethodRow key={id} label={label} method={method}>
                {method ? (
                  <Button
                    variant="outline"
                    disabled={busy || isLast}
                    title={isLast ? '마지막 로그인 수단은 해제할 수 없습니다' : undefined}
                    onClick={() => void unlink(id)}
                  >
                    연결 해제
                  </Button>
                ) : (
                  <Button disabled={busy} onClick={() => void link(id)}>
                    연결
                  </Button>
                )}
              </MethodRow>
            );
          })}
        </ul>
      )}
    </section>
  );
}

interface Message {
  text: string;
  error: boolean;
}

// api가 연결을 마치고 붙여 보낸 결과(?linked=, ?error=)를 문구로 바꾼다
function linkResultMessage(params: URLSearchParams): Message | null {
  const error = params.get('error');
  if (error) return { text: SOCIAL_LINK_ERRORS[error] ?? SOCIAL_LINK_ERRORS.link_failed, error: true };
  const linked = params.get('linked');
  if (linked) return { text: `${socialProviderLabel(linked)} 계정을 연결했습니다`, error: false };
  return null;
}

interface MethodRowProps {
  label: string;
  method?: LoginMethod;
  children: ReactNode;
}

function MethodRow({ label, method, children }: MethodRowProps) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div>
        <p className="text-sm font-medium text-slate-950">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500">
          {method ? `${new Date(method.linkedAt).toLocaleDateString('ko-KR')} 연결` : '연결 안 됨'}
        </p>
      </div>
      {children}
    </li>
  );
}

export default LoginLinksSection;
