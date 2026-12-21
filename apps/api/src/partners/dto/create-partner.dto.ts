import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { PartyType, PaymentMethod } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';
import { CreatePartnerContactDto } from './create-partner-contact.dto.js';

// 길이 제한은 partners 컬럼 크기에 맞춘다. 선택 항목은 null로 비울 수 있다
export class CreatePartnerDto {
  @IsEnum(PartyType)
  partyType: PartyType;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  // 매입·매출 중 하나 이상 (서비스에서 확인). 빼면 매출거래처
  @IsOptional()
  @IsBoolean()
  isSupplier?: boolean;

  @IsOptional()
  @IsBoolean()
  isCustomer?: boolean;

  // 사업자 정보는 사업자 거래처만 저장한다 (개인이면 서비스에서 비운다)
  @IsOptional()
  @Matches(/^[0-9]{10}$/, { message: 'businessRegistrationNo는 숫자 10자리여야 합니다' })
  businessRegistrationNo?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  representativeName?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  businessType?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  businessItem?: string | null;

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

  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  taxInvoiceEmail?: string | null;

  @IsOptional()
  @Matches(/^[0-9]{5}$/, { message: 'zonecode는 숫자 5자리여야 합니다' })
  zonecode?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressDetail?: string | null;

  // 우편번호 서비스가 돌려준 도로명·지번 주소와 건물명
  @IsOptional()
  @IsString()
  @MaxLength(255)
  roadAddress?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  jibunAddress?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  buildingName?: string | null;

  @IsOptional()
  @IsEnum(PaymentMethod)
  defaultPaymentMethod?: PaymentMethod | null;

  // 1~31. 말일보다 크면 말일로 청구한다
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  defaultPaymentDay?: number | null;

  @IsOptional()
  @IsString()
  memo?: string | null;

  // 우리 쪽 담당 직원 (회사 멤버 id). 재직 중인 직원만, 서비스에서 확인
  @IsOptional()
  @IsUUID()
  managerMemberId?: string | null;

  // 거래처 쪽 담당자. 거래처와 함께 저장한다 (대표는 한 명까지, 서비스에서 확인)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CreatePartnerContactDto)
  contacts?: CreatePartnerContactDto[];
}
