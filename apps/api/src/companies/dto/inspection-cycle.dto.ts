import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class InspectionCycleDto {
  // 몇 개월마다 점검할지. null이면 점검하지 않는다
  @ValidateIf((o: InspectionCycleDto) => o.inspectionMonths !== null)
  @IsInt()
  @Min(1)
  @Max(60)
  inspectionMonths: number | null;
}
