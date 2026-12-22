import { Module } from '@nestjs/common';

import { AssetStatusService } from './asset-status.service.js';
import { AssetsController } from './assets.controller.js';
import { AssetsService } from './assets.service.js';

@Module({
  controllers: [AssetsController],
  providers: [AssetsService, AssetStatusService],
  exports: [AssetStatusService],
})
export class AssetsModule {}
