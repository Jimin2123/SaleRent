import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { InspectionCycleDto } from '../../companies/dto/inspection-cycle.dto.js';

export class ChangeInspectionDto extends InspectionCycleDto {
  // 점검할 날(1~31). 보내지 않으면 그대로 두고, null이면 정하지 않는다. 점검하지 않으면 함께 비운다
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  inspectionDay?: number | null;
}
