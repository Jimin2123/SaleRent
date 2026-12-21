import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

// 길이 제한은 partner_sites 컬럼 크기에 맞춘다. 선택 항목은 null로 비울 수 있다
export class CreatePartnerSiteDto {
  // 예: 본관 2층, 분관
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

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
  @IsString()
  memo?: string | null;
}
