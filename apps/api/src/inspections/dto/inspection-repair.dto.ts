import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';

// 점검하면서 고친 것. 완료한 AS로 남는다
export class InspectionRepairDto {
  // 고친 장비의 계약 줄 id. 점검한 날 이 계약으로 나가 있던 장비만 (서비스에서 확인)
  @IsUUID()
  rentalItemId: string;

  // 예: 종이 걸림
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  symptom: string;
}
