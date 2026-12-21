import type { ProductCategory } from '../generated/prisma/client.js';

// 대분류와 그 밑 중분류
export type ProductCategoryTree = ProductCategory & { children: ProductCategory[] };
