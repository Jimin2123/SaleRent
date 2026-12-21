import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../decorators/public.decorator.js';
import type { AuthRequest } from '../interfaces/auth.interface.js';
import type { AcceptedInvitation, InvitationPreview } from '../interfaces/invitation.interface.js';
import { InvitationTokenDto } from './dto/invitation-token.dto.js';
import { InvitationsService } from './invitations.service.js';

// 초대 메일의 링크로 들어온 사람이 쓰는 경로. 토큰은 경로·쿼리가 아니라 본문으로 받아 로그에 남지 않게 한다
// 새 계정 가입은 리프레시 쿠키를 심어야 해서 AuthController에 있다
@Controller('invitation-links')
export class InvitationLinksController {
  constructor(private readonly invitations: InvitationsService) {}

  // 토큰 대입을 막기 위해 IP당 10분에 30회로 제한한다
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @Public()
  @Post('preview')
  @HttpCode(200)
  preview(@Body() dto: InvitationTokenDto): Promise<InvitationPreview> {
    return this.invitations.preview(dto.token);
  }

  // 로그인한 기존 계정으로 수락
  @Post('accept')
  @HttpCode(200)
  accept(@Req() req: AuthRequest, @Body() dto: InvitationTokenDto): Promise<AcceptedInvitation> {
    return this.invitations.accept(req.user.id, dto.token);
  }
}
