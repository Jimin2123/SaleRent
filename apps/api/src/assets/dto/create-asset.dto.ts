import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';

import type { AssetStatus } from '../../generated/prisma/enums.js';
import { trim } from '../../utils/transform.util.js';

// 길이 제한은 assets 컬럼 크기에 맞춘다. 모르는 값은 비워 두고 나중에 채운다
export class CreateAssetDto {
  // 한 대씩 관리하는 판매중 품목만 (서비스에서 확인)
  @IsUUID()
  productId: string;

  // 비우면 자동으로 만든다 (AS-00001). 회사 안에서 겹치면 안 된다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  assetNo?: string;

  // 제조사 시리얼. 빈 문자열은 모름(null)으로 저장한다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  serialNo?: string | null;

  // 처음 상태. 임대중·판매완료는 계약·판매에서만 생긴다
  @IsOptional()
  @IsIn(['AVAILABLE', 'INSPECTING'])
  status?: Extract<AssetStatus, 'AVAILABLE' | 'INSPECTING'>;

  // 이 기기의 실제 사양 (예: { "메모리": "2GB", "카운터": 12000 })
  @IsOptional()
  @IsObject()
  specs?: Record<string, unknown> | null;

  // YYYY-MM-DD
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'purchasedAt은 YYYY-MM-DD 형식이어야 합니다' })
  purchasedAt?: string | null;

  // 원 단위
  @IsOptional()
  @IsInt()
  @Min(0)
  purchasePrice?: number | null;

  // 이 회사 거래처만
  @IsOptional()
  @IsUUID()
  purchasedFromPartnerId?: string | null;

  @IsOptional()
  @IsString()
  memo?: string | null;
}
