import { Reflector } from '@nestjs/core';

// 로그인 없이 부를 수 있는 경로. 붙이지 않은 경로는 전역 JwtAuthGuard가 액세스 토큰을 요구한다
export const Public = Reflector.createDecorator<void, true>({ transform: () => true });
