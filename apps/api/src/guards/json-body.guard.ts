import { Injectable, UnsupportedMediaTypeException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

// 본문이 있는 요청은 JSON만 받는다 (로그인 CSRF 방지)
// form(urlencoded)·text/plain은 다른 사이트가 preflight 없이 보낼 수 있어서, 공격자 계정으로 로그인시키는 데 쓰일 수 있다
// JSON은 다른 사이트에서 보내면 CORS preflight에 걸린다. 본문이 없는 요청(리프레시·로그아웃 등)은 그대로 통과
@Injectable()
export class JsonBodyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    // 빈 본문(Content-Length: 0)은 공격에 쓸 값이 없어 형식을 보지 않는다
    const length = req.headers['content-length'];
    const hasBody = length !== undefined ? length !== '0' : req.headers['transfer-encoding'] !== undefined;
    if (hasBody && !req.is('application/json')) {
      throw new UnsupportedMediaTypeException('Content-Type은 application/json이어야 합니다');
    }
    return true;
  }
}
