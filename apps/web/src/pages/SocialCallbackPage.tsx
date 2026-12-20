import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { api } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';

// api가 소셜 로그인을 마치고 1회용 코드를 붙여 보내는 화면. 코드를 토큰으로 바꾸고 첫 화면으로 간다
function SocialCallbackPage() {
  const [params] = useSearchParams();
  const status = useAuthStore((s) => s.status);
  const signIn = useAuthStore((s) => s.signIn);
  const navigate = useNavigate();
  // 코드는 한 번만 쓸 수 있어서, StrictMode가 effect를 두 번 돌려도 한 번만 보낸다
  const started = useRef(false);

  useEffect(() => {
    // 첫 화면의 로그인 상태 확인(restore)이 끝난 뒤에 바꾼다. 먼저 하면 늦게 실패한 restore가 방금 한 로그인을 풀 수 있다
    if (status === 'loading' || started.current) return;
    started.current = true;

    const fail = () => navigate('/', { replace: true, state: { socialError: 'social_failed' } });
    const code = params.get('code');
    if (!code) {
      fail();
      return;
    }
    api
      .post<{ accessToken: string }>('/auth/social/exchange', { code })
      .then(({ data }) => signIn(data.accessToken))
      .then(() => navigate('/', { replace: true }), fail);
  }, [status, params, signIn, navigate]);

  return <p className="text-sm text-slate-500">로그인 중입니다…</p>;
}

export default SocialCallbackPage;
