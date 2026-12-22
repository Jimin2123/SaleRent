-- CreateEnum
CREATE TYPE "proration_method" AS ENUM ('DAILY', 'FULL_MONTH');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "proration_method" "proration_method" NOT NULL DEFAULT 'DAILY';

-- AlterTable
ALTER TABLE "rental_contracts" ADD COLUMN     "proration_method" "proration_method" NOT NULL DEFAULT 'DAILY';

-- CreateTable
CREATE TABLE "rental_invoices" (
    "id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "supply_amount" INTEGER NOT NULL,
    "vat_amount" INTEGER NOT NULL,
    "total_amount" INTEGER NOT NULL,
    "contracts" JSONB NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,

    CONSTRAINT "rental_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_rental_invoices_company_month" ON "rental_invoices"("company_id", "month");

-- CreateIndex
CREATE INDEX "idx_rental_invoices_actor" ON "rental_invoices"("actor_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_invoices_partner_month" ON "rental_invoices"("partner_id", "month");

-- AddForeignKey
ALTER TABLE "rental_invoices" ADD CONSTRAINT "rental_invoices_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_invoices" ADD CONSTRAINT "fk_rental_invoices_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rental_invoices" ADD CONSTRAINT "fk_rental_invoices_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 달은 그 달 1일로 적음
ALTER TABLE "rental_invoices"
  ADD CONSTRAINT "ck_rental_invoices_month"
  CHECK (EXTRACT(DAY FROM "month") = 1);

ALTER TABLE "rental_invoices"
  ADD CONSTRAINT "ck_rental_invoices_amounts"
  CHECK ("supply_amount" >= 0 AND "vat_amount" >= 0 AND "total_amount" = "supply_amount" + "vat_amount");
