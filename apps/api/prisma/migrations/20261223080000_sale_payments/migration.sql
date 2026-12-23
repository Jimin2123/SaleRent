-- AlterTable
ALTER TABLE "payment_allocations" ADD COLUMN     "sale_id" UUID,
ALTER COLUMN "invoice_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "idx_payment_allocations_sale" ON "payment_allocations"("sale_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_payment_allocations_payment_sale" ON "payment_allocations"("payment_id", "sale_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_sales_id_company_partner" ON "sales"("id", "company_id", "partner_id");

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "fk_payment_allocations_sale" FOREIGN KEY ("sale_id", "company_id", "partner_id") REFERENCES "sales"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 청구서와 판매 중 하나에만 씀
ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "ck_payment_allocations_target"
  CHECK (num_nonnulls("invoice_id", "sale_id") = 1);
