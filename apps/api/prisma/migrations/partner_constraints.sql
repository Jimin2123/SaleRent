-- Prisma 스키마로 표현할 수 없는 제약 (Partner / PartnerContact / PartnerSite).
-- `npx prisma migrate dev --create-only --name add_partner` 로 생성된
-- migration.sql 맨 아래에 붙여 넣은 뒤 `npx prisma migrate dev` 로 적용.

-- 구매처·판매처 중 최소 하나
ALTER TABLE "partners"
  ADD CONSTRAINT "ck_partners_role"
  CHECK ("is_supplier" OR "is_customer");

-- 사업자등록번호는 있으면 숫자 10자리 (중복은 허용, 화면에서 경고)
ALTER TABLE "partners"
  ADD CONSTRAINT "ck_partners_biz_reg_no"
  CHECK ("biz_reg_no" IS NULL OR "biz_reg_no" ~ '^[0-9]{10}$');

-- 개인 거래처는 사업자 정보를 갖지 않음
ALTER TABLE "partners"
  ADD CONSTRAINT "ck_partners_individual_no_biz"
  CHECK (
    "party_type" = 'BUSINESS'
    OR ("biz_reg_no" IS NULL AND "representative_name" IS NULL
        AND "business_type" IS NULL AND "business_item" IS NULL)
  );

-- 기본 결제일은 1~31
ALTER TABLE "partners"
  ADD CONSTRAINT "ck_partners_payment_day"
  CHECK ("default_payment_day" IS NULL OR "default_payment_day" BETWEEN 1 AND 31);

-- 대표 담당자는 활성 상태여야 함
ALTER TABLE "partner_contacts"
  ADD CONSTRAINT "ck_partner_contacts_primary_active"
  CHECK (NOT "is_primary" OR "is_active");

-- 거래처당 대표 담당자는 한 명
CREATE UNIQUE INDEX "uk_partner_contacts_primary"
  ON "partner_contacts" ("partner_id")
  WHERE "is_primary";
