-- CreateTable
CREATE TABLE "inspections" (
    "id" UUID NOT NULL,
    "inspected_on" DATE NOT NULL,
    "work" VARCHAR(1000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "company_id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,

    CONSTRAINT "inspections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_inspections_contract_inspected" ON "inspections"("contract_id", "inspected_on");

-- CreateIndex
CREATE INDEX "idx_inspections_actor" ON "inspections"("actor_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contracts_id_company" ON "rental_contracts"("id", "company_id");

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "fk_inspections_contract" FOREIGN KEY ("contract_id", "company_id") REFERENCES "rental_contracts"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "fk_inspections_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
