import { createParamDecorator, InternalServerErrorException, type ExecutionContext } from '@nestjs/common';

import type { CompanyRequest } from '../interfaces/auth.interface.js';

// CompanyGuard가 확인한 회사 멤버. 서비스는 여기의 companyId로 조회·수정 범위를 좁힌다
// CompanyGuard 없이 쓰면 회사 범위 없이 동작하지 않도록 서버 오류로 막는다
export const CurrentMember = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { member } = context.switchToHttp().getRequest<CompanyRequest>();
  if (!member) throw new InternalServerErrorException('CompanyGuard가 적용되지 않은 경로입니다');
  return member;
});
