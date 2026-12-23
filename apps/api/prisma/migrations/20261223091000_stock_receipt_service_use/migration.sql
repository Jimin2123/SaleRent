-- CreateIndex
CREATE INDEX "idx_stock_movements_source" ON "stock_movements"("source_id");

-- raw-sql

-- 사유와 원본 종류가 맞는 조합만 허용
-- 매입 문서 없이 화면에서 바로 하는 입고(PURCHASE·MANUAL)와 AS 방문 기록에서 쓴 소모품을 더함
-- allow-drop
ALTER TABLE "stock_movements" DROP CONSTRAINT "ck_stock_movements_reason_source";
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_reason_source"
  CHECK (
    ("reason" = 'PURCHASE'                              AND "source_type" IN ('PURCHASE', 'MANUAL')) OR
    ("reason" IN ('SALE', 'SALE_RETURN')                AND "source_type" = 'SALES_ORDER') OR
    ("reason" = 'DISPOSAL'                              AND "source_type" = 'MANUAL') OR
    ("reason" = 'ADJUSTMENT'                            AND "source_type" IN ('STOCK_COUNT', 'MANUAL')) OR
    ("reason" IN ('SERVICE_USE', 'SERVICE_USE_CANCEL')  AND "source_type" = 'SERVICE_VISIT')
  );

-- 사유와 방향(+/-) 일치 (실사 조정만 양방향)
-- allow-drop
ALTER TABLE "stock_movements" DROP CONSTRAINT "ck_stock_movements_direction";
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_direction"
  CHECK (
    ("reason" IN ('PURCHASE', 'SALE_RETURN', 'SERVICE_USE_CANCEL') AND "quantity_delta" > 0) OR
    ("reason" IN ('SALE', 'DISPOSAL', 'SERVICE_USE')               AND "quantity_delta" < 0) OR
    ("reason" = 'ADJUSTMENT')
  );

-- 재고 실사와 AS에서 쓴 소모품은 수량 품목 전용이라 자산 이력에는 쓸 수 없음
-- allow-drop
ALTER TABLE "asset_status_histories" DROP CONSTRAINT "ck_asset_status_histories_source_type";
ALTER TABLE "asset_status_histories"
  ADD CONSTRAINT "ck_asset_status_histories_source_type"
  CHECK ("source_type" NOT IN ('STOCK_COUNT', 'SERVICE_VISIT'));
