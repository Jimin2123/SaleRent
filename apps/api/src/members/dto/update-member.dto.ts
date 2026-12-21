import { IsEnum, IsIn, IsOptional } from 'class-validator';

import { MemberStatus, type MemberRole } from '../../generated/prisma/enums.js';

export class UpdateMemberDto {
  // 대표로 바꾸는 것은 위임으로만
  @IsOptional()
  @IsIn(['MANAGER', 'STAFF'])
  role?: Exclude<MemberRole, 'OWNER'>;

  // SUSPENDED: 정지, ACTIVE: 정지 해제, LEFT: 퇴사
  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;
}
