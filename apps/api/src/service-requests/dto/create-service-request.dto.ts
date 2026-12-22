import { Transform } from 'class-transformer';
import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class CreateServiceRequestDto {
  @IsUUID()
  partnerId: string;

  // 고장 난 임대 장비의 계약 줄 id (자산 id가 아님). 우리가 빌려준 장비가 아니면 비운다
  @IsOptional()
  @IsUUID()
  rentalItemId?: string | null;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  symptom: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  contactName?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  contactPhone?: string | null;

  // 담당 직원 (회사 멤버 id)
  @IsOptional()
  @IsUUID()
  assigneeMemberId?: string | null;

  // 방문 예정일 (YYYY-MM-DD)
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'visitDueOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  visitDueOn?: string | null;
}
