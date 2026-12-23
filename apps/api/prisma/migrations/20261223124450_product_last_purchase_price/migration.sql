-- AlterTable
ALTER TABLE "products" ADD COLUMN     "last_purchase_price" INTEGER;

-- raw-sql

ALTER TABLE "products"
  ADD CONSTRAINT "ck_products_last_purchase_price"
  CHECK ("last_purchase_price" >= 0);
