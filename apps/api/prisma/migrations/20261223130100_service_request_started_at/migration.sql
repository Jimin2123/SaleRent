-- AlterTable
ALTER TABLE "service_requests" ADD COLUMN     "started_at" TIMESTAMPTZ(6);

-- raw-sql

-- 끝나지 않은 접수에는 끝낸 때와 직원이 없고, 끝난 접수에는 둘 다 있음
-- 진행 중도 끝나지 않은 상태라 아래에서 옮기기 전에 먼저 바꾼다
-- allow-drop
ALTER TABLE "service_requests" DROP CONSTRAINT "ck_service_requests_closed";
ALTER TABLE "service_requests"
  ADD CONSTRAINT "ck_service_requests_closed"
  CHECK (
    ("status" IN ('OPEN', 'IN_PROGRESS')) = ("closed_at" IS NULL)
    AND ("closed_at" IS NULL) = ("closed_by_member_id" IS NULL)
  );

-- 이미 방문했거나 접수한 뒤 장비를 회수한 것은 시작한 것으로 본다
UPDATE "service_requests" r
SET "started_at" = s."started_at"
FROM (
  SELECT r."id", COALESCE(
    (SELECT MIN(v."created_at") FROM "service_visits" v WHERE v."request_id" = r."id"),
    (SELECT r."created_at" FROM "rental_contract_items" i
     WHERE i."id" = r."rental_item_id" AND i."returned_at" >= (r."created_at" AT TIME ZONE 'Asia/Seoul')::date)
  ) AS "started_at"
  FROM "service_requests" r
) s
WHERE s."id" = r."id" AND s."started_at" IS NOT NULL;

UPDATE "service_requests" SET "status" = 'IN_PROGRESS' WHERE "status" = 'OPEN' AND "started_at" IS NOT NULL;

-- 접수면 시작한 때가 없고, 진행 중이면 있음
ALTER TABLE "service_requests"
  ADD CONSTRAINT "ck_service_requests_started"
  CHECK (
    ("status" <> 'OPEN' OR "started_at" IS NULL)
    AND ("status" <> 'IN_PROGRESS' OR "started_at" IS NOT NULL)
  );
