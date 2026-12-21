import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

// 길이 제한은 partner_contacts 컬럼 크기에 맞춘다. 선택 항목은 null로 비울 수 있다
export class CreatePartnerContactDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  title?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  department?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  // 대표로 정하면 같은 거래처의 기존 대표는 해제된다
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsString()
  memo?: string | null;
}
