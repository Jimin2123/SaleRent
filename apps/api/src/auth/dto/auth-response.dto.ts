import { ApiProperty } from '@nestjs/swagger';
import { MemberRole } from '../../generated/prisma/enums.js';

export class AuthUserDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiProperty({ description: '로그인 이메일' }) email: string;
}

export class CompanySummaryDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: MemberRole }) role: MemberRole;
}

export class SessionDto {
  @ApiProperty({ type: AuthUserDto }) user: AuthUserDto;

  @ApiProperty({ type: [CompanySummaryDto], description: '선택 가능한 소속 사업자 (ACTIVE 소속 + ACTIVE 사업자)' })
  companies: CompanySummaryDto[];

  @ApiProperty({
    type: CompanySummaryDto,
    nullable: true,
    description: '현재 선택된 사업자. 소속이 1개면 자동 선택, 0개 또는 2개 이상이면 null',
  })
  selectedCompany: CompanySummaryDto | null;
}

export class TokenResponseDto extends SessionDto {
  @ApiProperty() accessToken: string;
  @ApiProperty({ description: 'Access Token 만료까지 남은 초' }) expiresIn: number;
}
