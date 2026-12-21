import { ConfigService } from '@nestjs/config';

import { MailService } from './mail.service.js';

const config = (env: Record<string, string>) => new ConfigService(env);

describe('MailService', () => {
  it('테스트 환경에서는 SMTP에 접속하지 않고 보낸 내용을 돌려준다', async () => {
    const mail = new MailService(config({ NODE_ENV: 'test', MAIL_FROM: 'SaleRent <no-reply@example.com>' }));

    const info = await mail.send({ to: 'staff@example.com', subject: '초대', text: '본문' });

    expect(JSON.parse(info.message as string)).toMatchObject({
      from: { address: 'no-reply@example.com', name: 'SaleRent' },
      to: [{ address: 'staff@example.com' }],
      subject: '초대',
      text: '본문',
    });
  });

  it('발송에 실패하면 예외를 던진다', async () => {
    // 아무것도 듣지 않는 포트로 보내 접속 실패를 만든다
    const mail = new MailService(
      config({ NODE_ENV: 'development', SMTP_URL: 'smtp://127.0.0.1:1', MAIL_FROM: 'no-reply@example.com' }),
    );

    await expect(mail.send({ to: 'staff@example.com', subject: '초대', text: '본문' })).rejects.toThrow();
  });
});
