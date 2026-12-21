// 보낼 메일. 보내는 사람은 MAIL_FROM으로 고정한다
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}
