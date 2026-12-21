import { Navigate, useSearchParams } from 'react-router';

// 로그인은 첫 화면의 모달에서 한다. api가 소셜 로그인 실패로 /login?error=코드 로 보내면 모달에 이유를 띄운다
function LoginPage() {
  const [params] = useSearchParams();
  return <Navigate to="/" replace state={{ socialError: params.get('error') ?? 'social_failed' }} />;
}

export default LoginPage;
