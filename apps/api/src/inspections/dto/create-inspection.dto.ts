import { Transform } from 'class-transformer';
import { IsDateString, IsNotEmpty, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

export class CreateInspectionDto {
  @IsUUID()
  contractId: string;

  // 점검한 날 (YYYY-MM-DD). 오늘까지, 장비가 나가 있던 날만 (서비스에서 확인)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'inspectedOn은 YYYY-MM-DD 형식이어야 합니다' })
  @IsDateString({ strict: true })
  inspectedOn: string;

  // 예: 롤러 청소, 토너 교환
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  work: string;
}
