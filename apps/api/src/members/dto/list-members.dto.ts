import { IsEnum, IsOptional } from 'class-validator';

import { MemberStatus } from '../../generated/prisma/enums.js';

export class ListMembersDto {
  // 비우면 퇴사자를 뺀 전체 (재직·정지)
  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;
}
