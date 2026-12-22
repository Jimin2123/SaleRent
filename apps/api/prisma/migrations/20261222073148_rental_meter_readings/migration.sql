-- CreateEnum
CREATE TYPE "meter_reading_source" AS ENUM ('MANUAL', 'AUTO');

-- CreateTable
CREATE TABLE "rental_meter_readings" (
    "id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "read_on" DATE NOT NULL,
    "mono" INTEGER,
    "color" INTEGER,
    "source" "meter_reading_source" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "item_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "actor_member_id" UUID,

    CONSTRAINT "rental_meter_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_rental_meter_readings_actor" ON "rental_meter_readings"("actor_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_rental_meter_readings_item_month" ON "rental_meter_readings"("item_id", "month");

-- AddForeignKey
ALTER TABLE "rental_meter_readings" ADD CONSTRAINT "rental_meter_readings_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "rental_contract_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_meter_readings" ADD CONSTRAINT "fk_rental_meter_readings_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- raw-sql

-- 달은 그 달 1일로 적고, 검침일은 그보다 빠를 수 없음
ALTER TABLE "rental_meter_readings"
  ADD CONSTRAINT "ck_rental_meter_readings_month"
  CHECK (EXTRACT(DAY FROM "month") = 1 AND "read_on" >= "month");

-- 카운터는 하나 이상 있고 음수 불가
ALTER TABLE "rental_meter_readings"
  ADD CONSTRAINT "ck_rental_meter_readings_counters"
  CHECK (("mono" IS NOT NULL OR "color" IS NOT NULL) AND "mono" >= 0 AND "color" >= 0);

-- 직접 입력이면 입력한 직원이 있음
ALTER TABLE "rental_meter_readings"
  ADD CONSTRAINT "ck_rental_meter_readings_actor"
  CHECK ("source" <> 'MANUAL' OR "actor_member_id" IS NOT NULL);
