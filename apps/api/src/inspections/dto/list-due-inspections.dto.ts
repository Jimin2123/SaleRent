import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { trim } from '../../utils/transform.util.js';
import { ListInspectionsDto } from './list-inspections.dto.js';

export class ListDueInspectionsDto extends ListInspectionsDto {
  // 이 직원(회사 멤버 id)이 담당하는 거래처만
  @IsOptional()
  @IsUUID()
  managerMemberId?: string;

  // 거래처명·계약번호 중 하나에 들어 있으면 찾는다
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;
}
