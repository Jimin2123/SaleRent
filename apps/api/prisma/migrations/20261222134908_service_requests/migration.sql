-- CreateEnum
CREATE TYPE "service_request_status" AS ENUM ('OPEN', 'DONE', 'CANCELED');

-- CreateTable
CREATE TABLE "service_requests" (
    "id" UUID NOT NULL,
    "symptom" VARCHAR(500) NOT NULL,
    "contact_name" VARCHAR(50),
    "contact_phone" VARCHAR(20),
    "visit_due_on" DATE,
    "status" "service_request_status" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "closed_at" TIMESTAMPTZ(6),
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "rental_item_id" UUID,
    "assignee_member_id" UUID,
    "actor_member_id" UUID NOT NULL,
    "closed_by_member_id" UUID,

    CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_visits" (
    "id" UUID NOT NULL,
    "visited_on" DATE NOT NULL,
    "work" VARCHAR(1000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "company_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,

    CONSTRAINT "service_visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_service_requests_company_status_created" ON "service_requests"("company_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "idx_service_requests_partner" ON "service_requests"("partner_id");

-- CreateIndex
CREATE INDEX "idx_service_requests_rental_item" ON "service_requests"("rental_item_id");

-- CreateIndex
CREATE INDEX "idx_service_requests_assignee" ON "service_requests"("assignee_member_id");

-- CreateIndex
CREATE INDEX "idx_service_requests_actor" ON "service_requests"("actor_member_id");

-- CreateIndex
CREATE INDEX "idx_service_requests_closed_by" ON "service_requests"("closed_by_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_service_requests_id_company" ON "service_requests"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_service_visits_request_visited" ON "service_visits"("request_id", "visited_on");

-- CreateIndex
CREATE INDEX "idx_service_visits_actor" ON "service_visits"("actor_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_contract_items_id_company_partner" ON "rental_contract_items"("id", "company_id", "partner_id");

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "fk_service_requests_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "fk_service_requests_rental_item" FOREIGN KEY ("rental_item_id", "company_id", "partner_id") REFERENCES "rental_contract_items"("id", "company_id", "partner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "fk_service_requests_assignee" FOREIGN KEY ("assignee_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "fk_service_requests_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "fk_service_requests_closed_by" FOREIGN KEY ("closed_by_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "fk_service_visits_request" FOREIGN KEY ("request_id", "company_id") REFERENCES "service_requests"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "fk_service_visits_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 끝난 접수에만 끝낸 때와 직원이 있음
ALTER TABLE "service_requests"
  ADD CONSTRAINT "ck_service_requests_closed"
  CHECK (
    ("status" = 'OPEN') = ("closed_at" IS NULL)
    AND ("closed_at" IS NULL) = ("closed_by_member_id" IS NULL)
  );
