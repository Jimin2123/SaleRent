import type { INestApplication } from '@nestjs/common';

// 앱을 127.0.0.1의 빈 포트에 한 번 띄워 두고 테스트가 끝날 때까지 쓴다.
// app.init()만 하면 supertest가 요청마다 모든 주소(::)로 새 포트를 연다. macOS에서는 다른 프로그램이
// 127.0.0.1에 이미 열어 둔 포트와 겹칠 수 있고, 그러면 요청이 그 프로그램으로 가서 401·404가 온다
export async function listenLocal(app: INestApplication) {
  await app.listen(0, '127.0.0.1');
}
