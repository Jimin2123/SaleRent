-- AlterTable
ALTER TABLE "rental_contracts" ADD COLUMN     "inspection_day" SMALLINT;

-- raw-sql

ALTER TABLE "rental_contracts"
  ADD CONSTRAINT "ck_rental_contracts_inspection_day"
  CHECK ("inspection_day" IS NULL OR ("inspection_day" BETWEEN 1 AND 31 AND "inspection_months" IS NOT NULL));
