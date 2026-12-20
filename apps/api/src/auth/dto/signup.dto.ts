import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { CompanyType } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

// 길이 제한은 companies 컬럼 크기에 맞춘다
export class SignupCompanyDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsEnum(CompanyType)
  companyType: CompanyType;

  @Matches(/^[0-9]{10}$/, { message: 'businessRegistrationNo는 숫자 10자리여야 합니다' })
  businessRegistrationNo: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  representativeName: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  businessType?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  businessItem?: string;

  @Matches(/^[0-9]{5}$/, { message: 'zonecode는 숫자 5자리여야 합니다' })
  zonecode: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressDetail?: string;

  // 우편번호 서비스가 돌려준 도로명·지번 주소와 건물명
  @IsOptional()
  @IsString()
  @MaxLength(255)
  roadAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  jibunAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  buildingName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class SignupDto {
  // LOCAL 로그인 ID는 소문자로 저장한다 (ck_accounts_local_id_lower)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(255)
  email: string;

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

  @IsDefined()
  @ValidateNested()
  @Type(() => SignupCompanyDto)
  company: SignupCompanyDto;
}
