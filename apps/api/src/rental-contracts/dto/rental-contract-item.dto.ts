import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

// 계약에 담는 장비 한 대. 금액은 원 단위, 부가세 별도
export class RentalContractItemDto {
  // 렌탈할 수 있는 품목의 자산만 (서비스에서 확인)
  @IsUUID()
  assetId: string;

  // 설치 장소. 계약 거래처의 사용 중인 장소만. 비우면 거래처 주소
  @IsOptional()
  @IsUUID()
  siteId?: string | null;

  // 기본 임대료
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  monthlyFee: number;

  // 기본 매수와 초과 단가(장당)는 함께 넣는다. 둘 다 비우면 그 카운터를 검침하지 않는다
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  monoIncluded?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  monoUnitFee?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  colorIncluded?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  colorUnitFee?: number | null;
}
