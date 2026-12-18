import { Reflector } from '@nestjs/core';

import type { MemberRole } from '../generated/prisma/enums.js';

// CompanyGuard 경로의 최소 역할 (OWNER > MANAGER > STAFF). 붙이지 않으면 회사 멤버 누구나
export const Roles = Reflector.createDecorator<MemberRole>();
