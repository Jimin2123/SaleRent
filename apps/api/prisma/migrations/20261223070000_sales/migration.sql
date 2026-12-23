-- CreateEnum
CREATE TYPE "sale_status" AS ENUM ('WAITING', 'SHIPPED', 'CANCELED');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "sale_vat_included" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "sales" (
    "id" UUID NOT NULL,
    "sale_no" VARCHAR(20) NOT NULL,
    "status" "sale_status" NOT NULL,
    "sold_on" DATE NOT NULL,
    "shipped_on" DATE,
    "vat_included" BOOLEAN NOT NULL,
    "supply_amount" INTEGER NOT NULL,
    "vat_amount" INTEGER NOT NULL,
    "total_amount" INTEGER NOT NULL,
    "due_date" DATE,
    "payment_method" "payment_method",
    "memo" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceled_at" TIMESTAMPTZ(6),
    "company_id" UUID NOT NULL,
    "partner_id" UUID,
    "actor_member_id" UUID NOT NULL,
    "canceled_by_member_id" UUID,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_items" (
    "id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "company_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "asset_id" UUID,

    CONSTRAINT "sale_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_sales_company_sold_on" ON "sales"("company_id", "sold_on");

-- CreateIndex
CREATE INDEX "idx_sales_partner" ON "sales"("partner_id");

-- CreateIndex
CREATE INDEX "idx_sales_actor" ON "sales"("actor_member_id");

-- CreateIndex
CREATE INDEX "idx_sales_canceled_by" ON "sales"("canceled_by_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_sales_id_company" ON "sales"("id", "company_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_sales_company_sale_no" ON "sales"("company_id", "sale_no");

-- CreateIndex
CREATE INDEX "idx_sale_items_product" ON "sale_items"("product_id");

-- CreateIndex
CREATE INDEX "idx_sale_items_asset" ON "sale_items"("asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_sale_items_sale_asset" ON "sale_items"("sale_id", "asset_id");

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "fk_sales_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "fk_sales_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "fk_sales_canceled_by" FOREIGN KEY ("canceled_by_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sale_items" ADD CONSTRAINT "fk_sale_items_sale" FOREIGN KEY ("sale_id", "company_id") REFERENCES "sales"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sale_items" ADD CONSTRAINT "fk_sale_items_product" FOREIGN KEY ("product_id", "company_id") REFERENCES "products"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sale_items" ADD CONSTRAINT "fk_sale_items_asset" FOREIGN KEY ("asset_id", "company_id") REFERENCES "assets"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 출고 전이면 출고한 날이 없고, 출고했으면 있음. 취소한 판매는 출고했던 날을 남김
ALTER TABLE "sales"
  ADD CONSTRAINT "ck_sales_shipped"
  CHECK (
    ("status" <> 'WAITING' OR "shipped_on" IS NULL)
    AND ("status" <> 'SHIPPED' OR "shipped_on" IS NOT NULL)
    AND "shipped_on" >= "sold_on"
  );

-- 취소한 판매에만 취소한 때와 직원이 있음
ALTER TABLE "sales"
  ADD CONSTRAINT "ck_sales_canceled"
  CHECK (
    ("status" = 'CANCELED') = ("canceled_at" IS NOT NULL)
    AND ("canceled_at" IS NULL) = ("canceled_by_member_id" IS NULL)
  );

ALTER TABLE "sales"
  ADD CONSTRAINT "ck_sales_amounts"
  CHECK ("supply_amount" >= 0 AND "vat_amount" >= 0 AND "total_amount" = "supply_amount" + "vat_amount");

-- 거래처가 있으면 결제 기한만, 없으면 바로 받은 방법만 있음
ALTER TABLE "sales"
  ADD CONSTRAINT "ck_sales_partner"
  CHECK (
    ("partner_id" IS NULL) = ("due_date" IS NULL)
    AND ("partner_id" IS NULL) = ("payment_method" IS NOT NULL)
  );

ALTER TABLE "sale_items"
  ADD CONSTRAINT "ck_sale_items_quantity"
  CHECK ("quantity" >= 1 AND ("asset_id" IS NULL OR "quantity" = 1));

ALTER TABLE "sale_items"
  ADD CONSTRAINT "ck_sale_items_amount"
  CHECK ("unit_price" >= 0 AND "amount" = "quantity"::bigint * "unit_price");
