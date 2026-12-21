import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { InvitationTokenDto } from './invitation-token.dto.js';

// 초대받은 사람의 새 계정 가입. 이메일은 초대받은 이메일로 정해지므로 받지 않는다
export class InvitationSignupDto extends InvitationTokenDto {
  // 상한은 해시 계산 비용을 막기 위한 값
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}
