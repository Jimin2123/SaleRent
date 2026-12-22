import { IsInt, IsOptional, Max, Min } from 'class-validator';

// 출고·반납할 때 읽은 카운터. 검침하는 색은 꼭 넣고, 검침하지 않는 색은 넣지 않는다 (서비스에서 확인)
export class CountersDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  mono?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  color?: number | null;
}
