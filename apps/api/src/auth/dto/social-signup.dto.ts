import { Transform, Type } from 'class-transformer';
import { IsDefined, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { SignupCompanyDto } from './signup.dto.js';

export class SocialTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  ticket: string;
}

// 이메일은 받지 않는다. 제공자가 확인한 이메일만 가입 티켓에서 가져와 저장한다
export class SocialSignupDto extends SocialTicketDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => SignupCompanyDto)
  company: SignupCompanyDto;
}
