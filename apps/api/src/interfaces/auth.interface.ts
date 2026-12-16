import type { Request } from 'express';

import type { SignupCompanyDto } from '../auth/dto/signup.dto.js';
import type { AuthProvider } from '../generated/prisma/enums.js';

// JwtAuthGuard가 req.user에 넣는 값
export interface AuthUser {
  id: string;
}

export type AuthRequest = Request & { user: AuthUser };

// 대표 가입(로컬·소셜 공통)에 필요한 값
export interface OwnerInput {
  name: string;
  email: string | null;
  phone?: string;
  // LOCAL은 passwordHash가 있고, 소셜은 없다
  account: { provider: AuthProvider; providerUserId: string; passwordHash?: string };
  company: SignupCompanyDto;
}

// 연결된 로그인 수단 하나
export interface LoginMethod {
  provider: AuthProvider;
  linkedAt: Date;
  lastLoginAt: Date | null;
}

export interface MeResult {
  id: string;
  name: string;
  email: string | null;
  memberships: { company: { id: string; name: string }; role: string }[];
}
