import { Module } from '@nestjs/common';

import { ProductCategoriesController } from './product-categories.controller.js';
import { ProductCategoriesService } from './product-categories.service.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

@Module({
  controllers: [ProductCategoriesController, ProductsController],
  providers: [ProductCategoriesService, ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
