-- CreateEnum
CREATE TYPE "payment_due_month" AS ENUM ('SAME_MONTH', 'NEXT_MONTH');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "payment_due_month" "payment_due_month" NOT NULL DEFAULT 'NEXT_MONTH';

-- AlterTable
ALTER TABLE "rental_invoices" ADD COLUMN     "due_date" DATE;

-- 이미 확정한 청구서는 새 청구서와 같은 규칙으로 채운다: 다음 달의 가장 빠른 결제일, 결제일이 없거나 말일보다 크면 말일
UPDATE "rental_invoices" AS i
SET "due_date" = LEAST(
  (i."month" + INTERVAL '2 months' - INTERVAL '1 day')::date,
  (i."month" + INTERVAL '1 month')::date + COALESCE(
    (SELECT MIN((c ->> 'paymentDay')::int) FROM jsonb_array_elements(i."contracts") AS c), 31
  ) - 1
);

ALTER TABLE "rental_invoices" ALTER COLUMN "due_date" SET NOT NULL;

-- raw-sql

ALTER TABLE "rental_invoices"
  ADD CONSTRAINT "ck_rental_invoices_due_date"
  CHECK ("due_date" >= "month");
