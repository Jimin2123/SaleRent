import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

import type { MailMessage } from '../interfaces/mail.interface.js';

@Injectable()
export class MailService {
  private readonly transporter: Transporter;

  constructor(configService: ConfigService) {
    const from = configService.getOrThrow<string>('MAIL_FROM');
    // 테스트에서는 SMTP에 접속하지 않고 만든 메일을 JSON으로 돌려준다 (CI에는 메일 서버가 없다)
    this.transporter =
      configService.get<string>('NODE_ENV') === 'test'
        ? createTransport({ jsonTransport: true }, { from })
        : createTransport(configService.getOrThrow<string>('SMTP_URL'), { from });
  }

  // 발송이 실패하면 예외를 그대로 던져 호출한 쪽이 실패를 알 수 있게 한다
  async send(message: MailMessage) {
    return this.transporter.sendMail(message);
  }
}
