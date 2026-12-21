import axios, { isAxiosError, type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { useAuthStore } from '@/stores/authStore';

// 리프레시 토큰이 httpOnly 쿠키로 오가서 withCredentials를 켠다
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

// 갱신 중인 요청. 동시에 여러 요청이 401을 받아도 갱신은 한 번만 한다
// (리프레시 토큰은 한 번 쓰면 없어져서, 두 번 보내면 두 번째가 실패하고 로그아웃된다)
let refreshing: Promise<string> | null = null;

export function refreshAccessToken(): Promise<string> {
  // 탭끼리도 같은 쿠키를 쓰므로 Web Locks로 한 번에 한 탭만 갱신한다.
  // 기다린 탭은 앞 탭이 바꿔 둔 새 쿠키로 요청하게 된다.
  // Web Locks는 HTTPS·localhost에서만 있어서, 없으면(예: 개발 중 http://192.168.x.x) 그냥 보낸다
  const post = () => api.post<{ accessToken: string }>(REFRESH_URL);
  refreshing ??= (navigator.locks ? navigator.locks.request(REFRESH_URL, post) : post())
    .then((res) => {
      useAuthStore.setState({ accessToken: res.data.accessToken });
      return res.data.accessToken;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.request.use((config) => {
  const { accessToken, companyId } = useAuthStore.getState();
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  if (companyId) config.headers['X-Company-Id'] = companyId;
  return config;
});

// 액세스 토큰이 만료돼 401이 오면 한 번 갱신하고 같은 요청을 다시 보낸다
api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined;
  // 토큰 없이 보낸 요청(로그인 등)과 갱신 요청 자체의 401은 갱신으로 풀리지 않는다
  if (
    error.response?.status !== 401 ||
    !config?.headers.Authorization ||
    config.url === REFRESH_URL ||
    config.retried
  ) {
    throw error;
  }

  config.retried = true;
  try {
    config.headers.Authorization = `Bearer ${await refreshAccessToken()}`;
  } catch (refreshError) {
    // 리프레시 토큰이 거부됐을 때만 로그아웃한다. 네트워크 오류·서버 오류로 로그인을 풀지 않는다
    if (isAxiosError(refreshError) && refreshError.response?.status === 401) {
      useAuthStore.getState().expire();
    }
    throw error;
  }
  return api(config);
});

const REFRESH_URL = '/auth/refresh';
