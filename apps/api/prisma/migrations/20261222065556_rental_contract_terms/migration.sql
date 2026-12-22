-- AlterTable
ALTER TABLE "rental_contract_items" ADD COLUMN     "terminated_at" DATE;

-- AlterTable
ALTER TABLE "rental_contracts" ADD COLUMN     "end_reason" VARCHAR(255),
ADD COLUMN     "ended_at" DATE,
ADD COLUMN     "renewed_from_id" UUID;

-- CreateTable
CREATE TABLE "rental_contract_item_fees" (
    "id" UUID NOT NULL,
    "effective_month" DATE NOT NULL,
    "monthly_fee" INTEGER NOT NULL,
    "mono_included" INTEGER,
    "mono_unit_fee" INTEGER,
    "color_included" INTEGER,
    "color_unit_fee" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "item_id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,

    CONSTRAINT "rental_contract_item_fees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_rental_contract_item_fees_actor" ON "rental_contract_item_fees"("actor_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contract_item_fees_item_month" ON "rental_contract_item_fees"("item_id", "effective_month");

-- CreateIndex
CREATE INDEX "idx_rental_contracts_renewed_from" ON "rental_contracts"("renewed_from_id");

-- AddForeignKey
ALTER TABLE "rental_contracts" ADD CONSTRAINT "fk_rental_contracts_renewed_from" FOREIGN KEY ("renewed_from_id", "company_id", "partner_id") REFERENCES "rental_contracts"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rental_contract_item_fees" ADD CONSTRAINT "rental_contract_item_fees_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "rental_contract_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_contract_item_fees" ADD CONSTRAINT "fk_rental_contract_item_fees_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 종료한 날은 종료한 계약에만 있음
ALTER TABLE "rental_contracts"
  ADD CONSTRAINT "ck_rental_contracts_ended"
  CHECK (("status" = 'ENDED') = ("ended_at" IS NOT NULL) AND ("end_reason" IS NULL OR "ended_at" IS NOT NULL));

-- 나가 있는 장비는 반납해야 계약에서 뺄 수 있음
ALTER TABLE "rental_contract_items"
  ADD CONSTRAINT "ck_rental_contract_items_terminated"
  CHECK ("terminated_at" IS NULL OR "dispatched_at" IS NULL OR ("returned_at" IS NOT NULL AND "terminated_at" >= "returned_at"));

-- 적용 월은 그 달 1일
ALTER TABLE "rental_contract_item_fees"
  ADD CONSTRAINT "ck_rental_contract_item_fees_month"
  CHECK (EXTRACT(DAY FROM "effective_month") = 1);

-- 금액·매수는 음수 불가 (NULL이면 통과)
ALTER TABLE "rental_contract_item_fees"
  ADD CONSTRAINT "ck_rental_contract_item_fees_non_negative"
  CHECK (
    "monthly_fee" >= 0 AND "mono_included" >= 0 AND "mono_unit_fee" >= 0
    AND "color_included" >= 0 AND "color_unit_fee" >= 0
  );

-- 기본 매수와 초과 단가는 둘 다 있거나 둘 다 없음
ALTER TABLE "rental_contract_item_fees"
  ADD CONSTRAINT "ck_rental_contract_item_fees_counter_pair"
  CHECK (
    ("mono_included" IS NULL) = ("mono_unit_fee" IS NULL)
    AND ("color_included" IS NULL) = ("color_unit_fee" IS NULL)
  );
