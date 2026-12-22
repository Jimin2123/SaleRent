-- AlterTable
ALTER TABLE "rental_contract_items" ADD COLUMN     "color_end" INTEGER,
ADD COLUMN     "color_start" INTEGER,
ADD COLUMN     "dispatched_at" DATE,
ADD COLUMN     "mono_end" INTEGER,
ADD COLUMN     "mono_start" INTEGER,
ADD COLUMN     "replaces_id" UUID,
ADD COLUMN     "returned_at" DATE;

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contract_items_id_contract" ON "rental_contract_items"("id", "contract_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contract_items_replaces" ON "rental_contract_items"("replaces_id", "contract_id");

-- AddForeignKey
ALTER TABLE "rental_contract_items" ADD CONSTRAINT "fk_rental_contract_items_replaces" FOREIGN KEY ("replaces_id", "contract_id") REFERENCES "rental_contract_items"("id", "contract_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 한 자산은 동시에 한 계약에만 나갈 수 있음
CREATE UNIQUE INDEX "uk_rental_contract_items_open_asset"
  ON "rental_contract_items" ("asset_id")
  WHERE "dispatched_at" IS NOT NULL AND "returned_at" IS NULL;

-- 반납은 출고한 뒤에만
ALTER TABLE "rental_contract_items"
  ADD CONSTRAINT "ck_rental_contract_items_returned"
  CHECK ("returned_at" IS NULL OR ("dispatched_at" IS NOT NULL AND "returned_at" >= "dispatched_at"));

-- 시작 카운터는 출고했을 때, 끝 카운터는 반납했을 때만 있고, 끝은 시작보다 작을 수 없음
ALTER TABLE "rental_contract_items"
  ADD CONSTRAINT "ck_rental_contract_items_counters"
  CHECK (
    "mono_start" >= 0 AND "color_start" >= 0
    AND ("dispatched_at" IS NOT NULL OR ("mono_start" IS NULL AND "color_start" IS NULL))
    AND ("returned_at" IS NOT NULL OR ("mono_end" IS NULL AND "color_end" IS NULL))
    AND ("mono_end" IS NULL OR ("mono_start" IS NOT NULL AND "mono_end" >= "mono_start"))
    AND ("color_end" IS NULL OR ("color_start" IS NOT NULL AND "color_end" >= "color_start"))
  );
