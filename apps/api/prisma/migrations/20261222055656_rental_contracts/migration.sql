-- CreateEnum
CREATE TYPE "rental_contract_status" AS ENUM ('DRAFT', 'ACTIVE', 'ENDED', 'CANCELED');

-- CreateEnum
CREATE TYPE "allowance_method" AS ENUM ('PER_ASSET', 'POOLED');

-- CreateTable
CREATE TABLE "rental_contracts" (
    "id" UUID NOT NULL,
    "contract_no" VARCHAR(20) NOT NULL,
    "status" "rental_contract_status" NOT NULL DEFAULT 'DRAFT',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "payment_method" "payment_method",
    "payment_day" SMALLINT,
    "allowance_method" "allowance_method" NOT NULL DEFAULT 'PER_ASSET',
    "deposit" INTEGER NOT NULL DEFAULT 0,
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,

    CONSTRAINT "rental_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_contract_items" (
    "id" UUID NOT NULL,
    "monthly_fee" INTEGER NOT NULL,
    "mono_included" INTEGER,
    "mono_unit_fee" INTEGER,
    "color_included" INTEGER,
    "color_unit_fee" INTEGER,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "site_id" UUID,

    CONSTRAINT "rental_contract_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_rental_contracts_company_status" ON "rental_contracts"("company_id", "status");

-- CreateIndex
CREATE INDEX "idx_rental_contracts_partner" ON "rental_contracts"("partner_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contracts_id_company_partner" ON "rental_contracts"("id", "company_id", "partner_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contracts_company_contract_no" ON "rental_contracts"("company_id", "contract_no");

-- CreateIndex
CREATE INDEX "idx_rental_contract_items_contract" ON "rental_contract_items"("contract_id");

-- CreateIndex
CREATE INDEX "idx_rental_contract_items_asset" ON "rental_contract_items"("asset_id");

-- CreateIndex
CREATE INDEX "idx_rental_contract_items_site" ON "rental_contract_items"("site_id");

-- AddForeignKey
ALTER TABLE "rental_contracts" ADD CONSTRAINT "rental_contracts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_contracts" ADD CONSTRAINT "fk_rental_contracts_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rental_contract_items" ADD CONSTRAINT "fk_rental_contract_items_contract" FOREIGN KEY ("contract_id", "company_id", "partner_id") REFERENCES "rental_contracts"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rental_contract_items" ADD CONSTRAINT "fk_rental_contract_items_asset" FOREIGN KEY ("asset_id", "company_id") REFERENCES "assets"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rental_contract_items" ADD CONSTRAINT "fk_rental_contract_items_site" FOREIGN KEY ("site_id", "partner_id") REFERENCES "partner_sites"("id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 만기일은 시작일보다 빠를 수 없음
ALTER TABLE "rental_contracts"
  ADD CONSTRAINT "ck_rental_contracts_period"
  CHECK ("end_date" >= "start_date");

ALTER TABLE "rental_contracts"
  ADD CONSTRAINT "ck_rental_contracts_payment_day"
  CHECK ("payment_day" IS NULL OR "payment_day" BETWEEN 1 AND 31);

ALTER TABLE "rental_contracts"
  ADD CONSTRAINT "ck_rental_contracts_deposit"
  CHECK ("deposit" >= 0);

-- 금액·매수는 음수 불가 (NULL이면 통과)
ALTER TABLE "rental_contract_items"
  ADD CONSTRAINT "ck_rental_contract_items_non_negative"
  CHECK (
    "monthly_fee" >= 0 AND "mono_included" >= 0 AND "mono_unit_fee" >= 0
    AND "color_included" >= 0 AND "color_unit_fee" >= 0
  );

-- 기본 매수와 초과 단가는 둘 다 있거나 둘 다 없음
ALTER TABLE "rental_contract_items"
  ADD CONSTRAINT "ck_rental_contract_items_counter_pair"
  CHECK (
    ("mono_included" IS NULL) = ("mono_unit_fee" IS NULL)
    AND ("color_included" IS NULL) = ("color_unit_fee" IS NULL)
  );
