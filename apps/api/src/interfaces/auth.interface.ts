import type { Request } from 'express';

// JwtAuthGuard가 req.user에 넣는 값
export interface AuthUser {
  id: string;
}

export type AuthRequest = Request & { user: AuthUser };

export interface MeResult {
  id: string;
  name: string;
  email: string | null;
  memberships: { company: { id: string; name: string }; role: string }[];
}
