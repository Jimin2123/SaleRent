import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListMovementsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  size: number = 20;
}
