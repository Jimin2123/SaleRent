import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

// argon2id (라이브러리 기본값: memory 19MiB, iterations 2, parallelism 1 = OWASP 권장 최소값)
@Injectable()
export class PasswordService {
  // 계정이 없을 때도 같은 시간만큼 해시를 계산해서, 응답 시간으로 가입 여부를 알 수 없게 한다
  private readonly dummyHash: Promise<string> = hash('dummy-password-for-timing');

  hash(password: string): Promise<string> {
    return hash(password);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      // 형식이 깨진 해시는 불일치로 본다
      return false;
    }
  }

  async verifyDummy(password: string): Promise<void> {
    await this.verify(await this.dummyHash, password);
  }
}
