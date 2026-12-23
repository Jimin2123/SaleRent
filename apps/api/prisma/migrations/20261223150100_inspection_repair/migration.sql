-- AlterTable
ALTER TABLE "inspections" ADD COLUMN     "service_request_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "uk_inspections_service_request" ON "inspections"("service_request_id", "company_id");

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "fk_inspections_service_request" FOREIGN KEY ("service_request_id", "company_id") REFERENCES "service_requests"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 정기점검에서 쓴 소모품을 더함
-- allow-drop
ALTER TABLE "stock_movements" DROP CONSTRAINT "ck_stock_movements_reason_source";
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_reason_source"
  CHECK (
    ("reason" = 'PURCHASE'                              AND "source_type" IN ('PURCHASE', 'MANUAL')) OR
    ("reason" IN ('SALE', 'SALE_RETURN')                AND "source_type" = 'SALES_ORDER') OR
    ("reason" = 'DISPOSAL'                              AND "source_type" = 'MANUAL') OR
    ("reason" = 'ADJUSTMENT'                            AND "source_type" IN ('STOCK_COUNT', 'MANUAL')) OR
    ("reason" IN ('SERVICE_USE', 'SERVICE_USE_CANCEL')  AND "source_type" IN ('SERVICE_VISIT', 'INSPECTION'))
  );

-- 재고 실사와 AS·정기점검에서 쓴 소모품은 수량 품목 전용이라 자산 이력에는 쓸 수 없음
-- allow-drop
ALTER TABLE "asset_status_histories" DROP CONSTRAINT "ck_asset_status_histories_source_type";
ALTER TABLE "asset_status_histories"
  ADD CONSTRAINT "ck_asset_status_histories_source_type"
  CHECK ("source_type" NOT IN ('STOCK_COUNT', 'SERVICE_VISIT', 'INSPECTION'));
