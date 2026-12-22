-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "received_on" DATE NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "payment_method" NOT NULL,
    "memo" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceled_at" TIMESTAMPTZ(6),
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "bank_account_id" UUID,
    "actor_member_id" UUID NOT NULL,
    "canceled_by_member_id" UUID,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_payments_company_received_on" ON "payments"("company_id", "received_on");

-- CreateIndex
CREATE INDEX "idx_payments_partner" ON "payments"("partner_id");

-- CreateIndex
CREATE INDEX "idx_payments_bank_account" ON "payments"("bank_account_id");

-- CreateIndex
CREATE INDEX "idx_payments_actor" ON "payments"("actor_member_id");

-- CreateIndex
CREATE INDEX "idx_payments_canceled_by" ON "payments"("canceled_by_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_payments_id_company_partner" ON "payments"("id", "company_id", "partner_id");

-- CreateIndex
CREATE INDEX "idx_payment_allocations_invoice" ON "payment_allocations"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_payment_allocations_payment_invoice" ON "payment_allocations"("payment_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_company_bank_accounts_id_company" ON "company_bank_accounts"("id", "company_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_invoices_id_company_partner" ON "rental_invoices"("id", "company_id", "partner_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "fk_payments_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "fk_payments_bank_account" FOREIGN KEY ("bank_account_id", "company_id") REFERENCES "company_bank_accounts"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "fk_payments_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "fk_payments_canceled_by" FOREIGN KEY ("canceled_by_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "fk_payment_allocations_payment" FOREIGN KEY ("payment_id", "company_id", "partner_id") REFERENCES "payments"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "fk_payment_allocations_invoice" FOREIGN KEY ("invoice_id", "company_id", "partner_id") REFERENCES "rental_invoices"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

ALTER TABLE "payments"
  ADD CONSTRAINT "ck_payments_amount"
  CHECK ("amount" > 0);

-- 취소한 때와 취소한 직원은 함께 있음
ALTER TABLE "payments"
  ADD CONSTRAINT "ck_payments_canceled"
  CHECK (("canceled_at" IS NULL) = ("canceled_by_member_id" IS NULL));

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "ck_payment_allocations_amount"
  CHECK ("amount" > 0);
