import { Module } from '@nestjs/common';

import { InvitationLinksController } from './invitation-links.controller.js';
import { InvitationsController } from './invitations.controller.js';
import { InvitationsService } from './invitations.service.js';

@Module({
  controllers: [InvitationsController, InvitationLinksController],
  providers: [InvitationsService],
  // 초대로 새 계정 가입(AuthController)이 쓴다
  exports: [InvitationsService],
})
export class InvitationsModule {}
