-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "inspection_months" SMALLINT;

-- AlterTable
ALTER TABLE "rental_contracts" ADD COLUMN     "inspection_months" SMALLINT;

-- raw-sql

ALTER TABLE "companies"
  ADD CONSTRAINT "ck_companies_inspection_months"
  CHECK ("inspection_months" BETWEEN 1 AND 60);

ALTER TABLE "rental_contracts"
  ADD CONSTRAINT "ck_rental_contracts_inspection_months"
  CHECK ("inspection_months" BETWEEN 1 AND 60);
