import axios from 'axios';

// 리프레시 토큰이 httpOnly 쿠키로 오가서 withCredentials를 켠다
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});
