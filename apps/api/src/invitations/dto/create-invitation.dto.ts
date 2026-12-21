import { Transform } from 'class-transformer';
import { IsEmail, IsIn, MaxLength } from 'class-validator';

import type { MemberRole } from '../../generated/prisma/enums.js';

export class CreateInvitationDto {
  // 초대 이메일은 소문자로 저장한다 (ck_company_invitations_email_lower)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(255)
  email: string;

  // OWNER로는 초대할 수 없다 (위임으로만)
  @IsIn(['MANAGER', 'STAFF'])
  role: Exclude<MemberRole, 'OWNER'>;
}
