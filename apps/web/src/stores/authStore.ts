import { create } from 'zustand';

import { api, refreshAccessToken } from '@/api/client';

// GET /auth/me 응답
export interface Me {
  id: string;
  name: string;
  email: string | null;
  memberships: { company: { id: string; name: string }; role: string }[];
}

// loading: 첫 화면에서 리프레시 쿠키로 로그인 상태를 확인하는 중
type AuthStatus = 'loading' | 'guest' | 'authenticated';

interface AuthStore {
  status: AuthStatus;
  user: Me | null;
  // 액세스 토큰은 XSS로 빼가기 어렵게 메모리(이 store)에만 둔다. 새로고침하면 리프레시 쿠키로 다시 받는다
  accessToken: string | null;
  // 회사 데이터 API에 X-Company-Id로 보내는 현재 회사. 마지막에 고른 회사를 기억하고, 없으면 첫 소속 회사를 쓴다
  companyId: string | null;
  login: (email: string, password: string) => Promise<void>;
  // 가입·소셜 로그인처럼 액세스 토큰을 직접 받은 뒤 로그인 상태로 만든다
  signIn: (accessToken: string) => Promise<void>;
  logout: () => Promise<void>;
  // 새로고침 직후 리프레시 쿠키로 로그인 상태를 되살린다
  restore: () => Promise<void>;
  // 토큰 갱신까지 실패해 로그인이 풀렸을 때
  expire: () => void;
  // 현재 회사를 바꾸고 기억해 둔다 (새로고침해도 유지)
  switchCompany: (companyId: string) => void;
}

export const useAuthStore = create<AuthStore>()((set, get) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  companyId: null,

  login: async (email, password) => {
    const { data } = await api.post<{ accessToken: string }>('/auth/login', { email, password });
    await get().signIn(data.accessToken);
  },

  signIn: async (accessToken) => {
    set({ accessToken });
    const { data } = await api.get<Me>('/auth/me');
    // 기억해 둔 회사의 소속이 끝났으면 첫 소속 회사로 돌아간다
    const saved = localStorage.getItem(COMPANY_KEY);
    const companyId =
      data.memberships.find((m) => m.company.id === saved)?.company.id ?? data.memberships[0]?.company.id ?? null;
    set({ status: 'authenticated', user: data, companyId });
  },

  // 서버 폐기가 실패해도 이 브라우저에서는 로그아웃 상태로 만든다
  logout: async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      get().expire();
    }
  },

  restore: async () => {
    try {
      await get().signIn(await refreshAccessToken());
    } catch {
      get().expire();
    }
  },

  expire: () => set({ status: 'guest', user: null, accessToken: null, companyId: null }),

  switchCompany: (companyId) => {
    localStorage.setItem(COMPANY_KEY, companyId);
    set({ companyId });
  },
}));

// 마지막에 고른 회사 id를 두는 localStorage 키 (비밀이 아니라 화면 선택값이다)
const COMPANY_KEY = 'salerent.companyId';
