-- AlterTable
ALTER TABLE "payment_allocations" ADD COLUMN     "service_request_id" UUID;

-- AlterTable
ALTER TABLE "service_requests" ADD COLUMN     "due_date" DATE,
ADD COLUMN     "has_vat" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "labor_fee" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "supply_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "total_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "vat_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "vat_included" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "service_visit_parts" (
    "id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "company_id" UUID NOT NULL,
    "visit_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,

    CONSTRAINT "service_visit_parts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_service_visit_parts_product" ON "service_visit_parts"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_service_visit_parts_visit_product" ON "service_visit_parts"("visit_id", "product_id");

-- CreateIndex
CREATE INDEX "idx_payment_allocations_service_request" ON "payment_allocations"("service_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_payment_allocations_payment_service_request" ON "payment_allocations"("payment_id", "service_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_service_requests_id_company_partner" ON "service_requests"("id", "company_id", "partner_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_service_visits_id_company" ON "service_visits"("id", "company_id");

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "fk_payment_allocations_service_request" FOREIGN KEY ("service_request_id", "company_id", "partner_id") REFERENCES "service_requests"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_visit_parts" ADD CONSTRAINT "fk_service_visit_parts_visit" FOREIGN KEY ("visit_id", "company_id") REFERENCES "service_visits"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_visit_parts" ADD CONSTRAINT "fk_service_visit_parts_product" FOREIGN KEY ("product_id", "company_id") REFERENCES "products"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 이미 접수한 AS도 회사 설정을 따른다
UPDATE "service_requests" r
SET "vat_included" = c."sale_vat_included"
FROM "companies" c
WHERE c."id" = r."company_id";

-- 이미 쓴 소모품은 재고 이력에서 옮긴다. 단가를 받지 않던 때라 0원으로 둔다
INSERT INTO "service_visit_parts" ("id", "quantity", "unit_price", "amount", "company_id", "visit_id", "product_id")
SELECT gen_random_uuid(), -SUM(m."quantity_delta"), 0, 0, m."company_id", v."id", m."product_id"
FROM "stock_movements" m
JOIN "service_visits" v ON v."id" = m."source_id" AND v."company_id" = m."company_id"
WHERE m."source_type" = 'SERVICE_VISIT' AND m."reason" = 'SERVICE_USE'
GROUP BY m."company_id", v."id", m."product_id";

-- 금액은 0 이상이고 합계가 맞음
ALTER TABLE "service_requests"
  ADD CONSTRAINT "ck_service_requests_amounts"
  CHECK (
    "labor_fee" >= 0 AND "supply_amount" >= 0 AND "vat_amount" >= 0
    AND "total_amount" = "supply_amount" + "vat_amount"
    AND ("has_vat" OR "vat_amount" = 0)
  );

-- 완료했고 받을 돈이 있을 때만 결제 기한이 있음
ALTER TABLE "service_requests"
  ADD CONSTRAINT "ck_service_requests_due_date"
  CHECK (("status" = 'DONE' AND "total_amount" > 0) = ("due_date" IS NOT NULL));

ALTER TABLE "service_visit_parts"
  ADD CONSTRAINT "ck_service_visit_parts_amount"
  CHECK ("quantity" > 0 AND "unit_price" >= 0 AND "amount" = "quantity"::bigint * "unit_price");

-- 청구서, 판매, AS 중 하나에만 씀
-- allow-drop
ALTER TABLE "payment_allocations" DROP CONSTRAINT "ck_payment_allocations_target";
ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "ck_payment_allocations_target"
  CHECK (num_nonnulls("invoice_id", "sale_id", "service_request_id") = 1);
