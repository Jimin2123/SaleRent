-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "auth_provider" AS ENUM ('LOCAL', 'GOOGLE', 'KAKAO', 'NAVER');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'SUSPENDED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "company_type" AS ENUM ('INDIVIDUAL', 'CORPORATION');

-- CreateEnum
CREATE TYPE "company_status" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "member_role" AS ENUM ('OWNER', 'MANAGER', 'STAFF');

-- CreateEnum
CREATE TYPE "member_status" AS ENUM ('ACTIVE', 'SUSPENDED', 'LEFT');

-- CreateEnum
CREATE TYPE "invitation_status" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'CANCELED');

-- CreateEnum
CREATE TYPE "product_type" AS ENUM ('EQUIPMENT', 'CONSUMABLE', 'SERVICE');

-- CreateEnum
CREATE TYPE "tracking_type" AS ENUM ('SERIAL', 'QUANTITY', 'NONE');

-- CreateEnum
CREATE TYPE "product_status" AS ENUM ('ACTIVE', 'DISCONTINUED');

-- CreateEnum
CREATE TYPE "asset_status" AS ENUM ('AVAILABLE', 'RENTED', 'INSPECTING', 'SOLD', 'DISPOSED');

-- CreateEnum
CREATE TYPE "history_source_type" AS ENUM ('MANUAL', 'PURCHASE', 'RENTAL_CONTRACT', 'SALES_ORDER', 'STOCK_COUNT');

-- CreateEnum
CREATE TYPE "stock_movement_reason" AS ENUM ('PURCHASE', 'SALE', 'SALE_RETURN', 'DISPOSAL', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "party_type" AS ENUM ('INDIVIDUAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "partner_status" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('CMS', 'BANK_TRANSFER', 'CARD', 'CASH');

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "provider" "auth_provider" NOT NULL,
    "provider_user_id" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255),
    "user_id" UUID NOT NULL,
    "linked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL,
    "asset_no" VARCHAR(50) NOT NULL,
    "serial_no" VARCHAR(100),
    "status" "asset_status" NOT NULL DEFAULT 'AVAILABLE',
    "specs" JSONB,
    "purchased_at" DATE,
    "purchase_price" INTEGER,
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_status_histories" (
    "id" UUID NOT NULL,
    "from_status" "asset_status",
    "to_status" "asset_status" NOT NULL,
    "reason" VARCHAR(255),
    "source_type" "history_source_type" NOT NULL,
    "source_id" UUID,
    "reverts_id" UUID,
    "actor_member_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "asset_id" UUID NOT NULL,

    CONSTRAINT "asset_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "company_type" "company_type" NOT NULL,
    "biz_reg_no" VARCHAR(10) NOT NULL,
    "representative_name" VARCHAR(50) NOT NULL,
    "business_type" VARCHAR(20),
    "business_item" VARCHAR(20),
    "phone" VARCHAR(20),
    "status" "company_status" NOT NULL DEFAULT 'ACTIVE',
    "zonecode" VARCHAR(5) NOT NULL,
    "address" VARCHAR(255) NOT NULL,
    "address_detail" VARCHAR(255),
    "jibun_address" VARCHAR(255),
    "road_address" VARCHAR(255),
    "building_name" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "biz_verified_at" TIMESTAMPTZ(6),

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_invitations" (
    "id" UUID NOT NULL,
    "invitee_email" VARCHAR(255) NOT NULL,
    "role" "member_role" NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "status" "invitation_status" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "company_id" UUID NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "accepted_by_user_id" UUID,

    CONSTRAINT "company_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_members" (
    "id" UUID NOT NULL,
    "role" "member_role" NOT NULL,
    "status" "member_status" NOT NULL DEFAULT 'ACTIVE',
    "company_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_stocks" (
    "product_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "inventory_stocks_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "partners" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "party_type" "party_type" NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_supplier" BOOLEAN NOT NULL DEFAULT false,
    "is_customer" BOOLEAN NOT NULL DEFAULT true,
    "biz_reg_no" VARCHAR(10),
    "representative_name" VARCHAR(50),
    "business_type" VARCHAR(20),
    "business_item" VARCHAR(20),
    "phone" VARCHAR(20),
    "email" VARCHAR(255),
    "tax_invoice_email" VARCHAR(255),
    "zonecode" VARCHAR(5),
    "address" VARCHAR(255),
    "address_detail" VARCHAR(255),
    "jibun_address" VARCHAR(255),
    "road_address" VARCHAR(255),
    "building_name" VARCHAR(100),
    "default_payment_method" "payment_method",
    "default_payment_day" SMALLINT,
    "status" "partner_status" NOT NULL DEFAULT 'ACTIVE',
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "manager_member_id" UUID,

    CONSTRAINT "partners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_contacts" (
    "id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "title" VARCHAR(50),
    "department" VARCHAR(50),
    "phone" VARCHAR(20),
    "email" VARCHAR(255),
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,

    CONSTRAINT "partner_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_sites" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "zonecode" VARCHAR(5),
    "address" VARCHAR(255),
    "address_detail" VARCHAR(255),
    "jibun_address" VARCHAR(255),
    "road_address" VARCHAR(255),
    "building_name" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,

    CONSTRAINT "partner_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "spec" VARCHAR(255),
    "product_type" "product_type" NOT NULL,
    "tracking_type" "tracking_type" NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "is_rentable" BOOLEAN NOT NULL DEFAULT false,
    "is_sellable" BOOLEAN NOT NULL DEFAULT false,
    "default_sale_price" INTEGER,
    "status" "product_status" NOT NULL DEFAULT 'ACTIVE',
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,
    "parent_id" UUID,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "quantity_delta" INTEGER NOT NULL,
    "reason" "stock_movement_reason" NOT NULL,
    "source_type" "history_source_type" NOT NULL,
    "source_id" UUID,
    "memo" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "company_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "email" VARCHAR(255),
    "phone" VARCHAR(20),
    "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
    "withdrawn_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uk_accounts_provider_user" ON "accounts"("provider", "provider_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_accounts_user_provider" ON "accounts"("user_id", "provider");

-- CreateIndex
CREATE INDEX "idx_assets_company_status" ON "assets"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uk_assets_id_company" ON "assets"("id", "company_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_assets_company_asset_no" ON "assets"("company_id", "asset_no");

-- CreateIndex
CREATE UNIQUE INDEX "uk_assets_product_serial" ON "assets"("product_id", "serial_no");

-- CreateIndex
CREATE INDEX "idx_asset_status_histories_actor" ON "asset_status_histories"("actor_member_id");

-- CreateIndex
CREATE INDEX "idx_asset_status_histories_asset_created" ON "asset_status_histories"("asset_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uk_asset_status_histories_id_asset" ON "asset_status_histories"("id", "asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_asset_status_histories_reverts" ON "asset_status_histories"("reverts_id", "asset_id");

-- CreateIndex
CREATE INDEX "idx_companies_name" ON "companies"("name");

-- CreateIndex
CREATE INDEX "idx_companies_biz_reg_no" ON "companies"("biz_reg_no");

-- CreateIndex
CREATE UNIQUE INDEX "uk_company_invitations_token" ON "company_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "idx_company_invitations_invited_by" ON "company_invitations"("invited_by_id");

-- CreateIndex
CREATE INDEX "idx_company_invitations_accepted_by" ON "company_invitations"("accepted_by_user_id");

-- CreateIndex
CREATE INDEX "idx_company_invitations_company_status" ON "company_invitations"("company_id", "status");

-- CreateIndex
CREATE INDEX "idx_company_members_user" ON "company_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_company_members_id_company" ON "company_members"("id", "company_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_company_members_company_user" ON "company_members"("company_id", "user_id");

-- CreateIndex
CREATE INDEX "idx_inventory_stocks_company" ON "inventory_stocks"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_inventory_stocks_product_company" ON "inventory_stocks"("product_id", "company_id");

-- CreateIndex
CREATE INDEX "idx_partners_company_name" ON "partners"("company_id", "name");

-- CreateIndex
CREATE INDEX "idx_partners_company_biz_reg_no" ON "partners"("company_id", "biz_reg_no");

-- CreateIndex
CREATE INDEX "idx_partners_company_phone" ON "partners"("company_id", "phone");

-- CreateIndex
CREATE INDEX "idx_partners_manager" ON "partners"("manager_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_partners_company_code" ON "partners"("company_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "uk_partners_id_company" ON "partners"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_partner_contacts_partner" ON "partner_contacts"("partner_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_partner_contacts_id_partner" ON "partner_contacts"("id", "partner_id");

-- CreateIndex
CREATE INDEX "idx_partner_sites_partner" ON "partner_sites"("partner_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_partner_sites_id_partner" ON "partner_sites"("id", "partner_id");

-- CreateIndex
CREATE INDEX "idx_products_company_category" ON "products"("company_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_products_company_code" ON "products"("company_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "uk_products_id_company" ON "products"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_product_categories_company_parent" ON "product_categories"("company_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "uk_product_categories_id_company" ON "product_categories"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_stock_movements_company_created" ON "stock_movements"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_stock_movements_actor" ON "stock_movements"("actor_member_id");

-- CreateIndex
CREATE INDEX "idx_stock_movements_product_created" ON "stock_movements"("product_id", "created_at");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "fk_assets_product" FOREIGN KEY ("product_id", "company_id") REFERENCES "products"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "asset_status_histories" ADD CONSTRAINT "fk_asset_status_histories_asset" FOREIGN KEY ("asset_id", "company_id") REFERENCES "assets"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "asset_status_histories" ADD CONSTRAINT "fk_asset_status_histories_reverts" FOREIGN KEY ("reverts_id", "asset_id") REFERENCES "asset_status_histories"("id", "asset_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "asset_status_histories" ADD CONSTRAINT "fk_asset_status_histories_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "company_invitations" ADD CONSTRAINT "company_invitations_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_invitations" ADD CONSTRAINT "fk_company_invitations_invited_by" FOREIGN KEY ("invited_by_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "company_invitations" ADD CONSTRAINT "company_invitations_accepted_by_user_id_fkey" FOREIGN KEY ("accepted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_stocks" ADD CONSTRAINT "fk_inventory_stocks_product" FOREIGN KEY ("product_id", "company_id") REFERENCES "products"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "partners" ADD CONSTRAINT "partners_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partners" ADD CONSTRAINT "fk_partners_manager" FOREIGN KEY ("manager_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "partner_contacts" ADD CONSTRAINT "fk_partner_contacts_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "partner_sites" ADD CONSTRAINT "fk_partner_sites_partner" FOREIGN KEY ("partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "fk_products_category" FOREIGN KEY ("category_id", "company_id") REFERENCES "product_categories"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_categories" ADD CONSTRAINT "fk_product_categories_parent" FOREIGN KEY ("parent_id", "company_id") REFERENCES "product_categories"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "fk_stock_movements_product" FOREIGN KEY ("product_id", "company_id") REFERENCES "products"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "fk_stock_movements_actor" FOREIGN KEY ("actor_member_id", "company_id") REFERENCES "company_members"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- ============================================================
-- 아래는 Prisma 스키마로 표현할 수 없는 제약 (CHECK, 부분 UNIQUE 등)
-- Prisma 7은 스키마에 없는 인덱스를 다음 migrate dev 때 DROP INDEX로 만들어 내므로
-- 새 마이그레이션을 적용하기 전에 반드시 `pnpm db:migrate:check`로 확인한다.
-- ============================================================
-- raw-sql (이 표시 아래에서 만든 객체는 scripts/check-migrations.mjs가 DROP을 막는다)

-- ------------------------------------------------------------
-- [check_constraints]
-- ------------------------------------------------------------

-- 탈퇴 상태와 탈퇴 일시는 항상 함께
ALTER TABLE "users"
  ADD CONSTRAINT "ck_users_withdrawn"
  CHECK (("status" = 'WITHDRAWN') = ("withdrawn_at" IS NOT NULL));

-- LOCAL이면 비밀번호 필수, 소셜이면 비밀번호 금지
ALTER TABLE "accounts"
  ADD CONSTRAINT "ck_accounts_password"
  CHECK (("provider" = 'LOCAL') = ("password_hash" IS NOT NULL));

-- LOCAL 로그인 ID는 소문자만 (대소문자 중복 가입 방지)
ALTER TABLE "accounts"
  ADD CONSTRAINT "ck_accounts_local_id_lower"
  CHECK ("provider" <> 'LOCAL' OR "provider_user_id" = lower("provider_user_id"));

-- ------------------------------------------------------------
-- [company_constraints]
-- ------------------------------------------------------------

-- 사업자등록번호는 숫자 10자리
ALTER TABLE "companies"
  ADD CONSTRAINT "ck_companies_biz_reg_no"
  CHECK ("biz_reg_no" ~ '^[0-9]{10}$');

-- 인증된 사업자등록번호만 중복 금지
CREATE UNIQUE INDEX "uk_companies_verified_biz_reg_no"
  ON "companies" ("biz_reg_no")
  WHERE "biz_verified_at" IS NOT NULL AND "status" <> 'CLOSED';

-- 퇴사 상태와 퇴사 일시는 항상 함께
ALTER TABLE "company_members"
  ADD CONSTRAINT "ck_company_members_left"
  CHECK (("status" = 'LEFT') = ("left_at" IS NOT NULL));

-- OWNER로는 초대할 수 없음 (OWNER는 위임으로만)
ALTER TABLE "company_invitations"
  ADD CONSTRAINT "ck_company_invitations_role"
  CHECK ("role" <> 'OWNER');

-- 초대 이메일은 소문자만
ALTER TABLE "company_invitations"
  ADD CONSTRAINT "ck_company_invitations_email_lower"
  CHECK ("invitee_email" = lower("invitee_email"));

-- 만료 시각은 생성 시각보다 뒤
ALTER TABLE "company_invitations"
  ADD CONSTRAINT "ck_company_invitations_expires"
  CHECK ("expires_at" > "created_at");

-- 수락 상태면 수락 일시와 수락자가 반드시 있음
ALTER TABLE "company_invitations"
  ADD CONSTRAINT "ck_company_invitations_accepted"
  CHECK (
    ("status" = 'ACCEPTED' AND "accepted_at" IS NOT NULL AND "accepted_by_user_id" IS NOT NULL)
    OR
    ("status" <> 'ACCEPTED' AND "accepted_at" IS NULL AND "accepted_by_user_id" IS NULL)
  );

-- 회사당 OWNER는 한 명 (퇴사한 LEFT만 제외. 정지(SUSPENDED) OWNER도 자리를 차지해서,
-- 정지 중에 새 OWNER를 만들었다가 정지 해제 때 OWNER가 둘이 되는 일을 막는다)
-- OWNER 위임은 기존 OWNER의 role을 먼저 바꾼 뒤 진행. OWNER 0명은 DB로 못 막으므로 서비스에서 OWNER의 정지·퇴사를 거부
CREATE UNIQUE INDEX "uk_company_members_owner"
  ON "company_members" ("company_id")
  WHERE "role" = 'OWNER' AND "status" <> 'LEFT';

-- 같은 사업자·같은 이메일로 대기 중인 초대는 하나만
-- 만료 시각이 지나도 status는 자동으로 EXPIRED가 되지 않으므로, 재초대 전에 서비스가 만료분을 EXPIRED로 바꿔야 함
CREATE UNIQUE INDEX "uk_company_invitations_pending"
  ON "company_invitations" ("company_id", "invitee_email")
  WHERE "status" = 'PENDING';

-- ------------------------------------------------------------
-- [product_inventory_constraints]
-- ------------------------------------------------------------

-- ---------------------------------------------------------------
-- product_categories
-- ---------------------------------------------------------------

-- 같은 회사, 같은 상위 분류 안에서 이름 중복 금지 (대분류끼리도 적용되도록 NULL을 같은 값으로 취급)
CREATE UNIQUE INDEX "uk_product_categories_company_parent_name"
  ON "product_categories" ("company_id", "parent_id", "name") NULLS NOT DISTINCT;

-- 자기 자신을 상위로 지정 금지
ALTER TABLE "product_categories"
  ADD CONSTRAINT "ck_product_categories_not_self_parent"
  CHECK ("parent_id" IS NULL OR "parent_id" <> "id");

-- ---------------------------------------------------------------
-- products
-- ---------------------------------------------------------------

-- 서비스 품목만 실물 없음(NONE)
ALTER TABLE "products"
  ADD CONSTRAINT "ck_products_service_tracking"
  CHECK (("product_type" = 'SERVICE') = ("tracking_type" = 'NONE'));

-- 렌탈은 한 대씩 관리하는 품목만 (계약에 Asset을 배정해야 하므로)
ALTER TABLE "products"
  ADD CONSTRAINT "ck_products_rentable_serial"
  CHECK (NOT "is_rentable" OR "tracking_type" = 'SERIAL');

-- 판매도 렌탈도 안 되는 품목 금지
ALTER TABLE "products"
  ADD CONSTRAINT "ck_products_has_usage"
  CHECK ("is_rentable" OR "is_sellable");

-- 금액은 0 이상
-- (렌탈 요금제 모델 추가 시 default_monthly_rent / product_rental_plans 제약도 함께 추가)
ALTER TABLE "products"
  ADD CONSTRAINT "ck_products_default_sale_price"
  CHECK ("default_sale_price" IS NULL OR "default_sale_price" >= 0);

-- ---------------------------------------------------------------
-- assets
-- ---------------------------------------------------------------

ALTER TABLE "assets"
  ADD CONSTRAINT "ck_assets_purchase_price"
  CHECK ("purchase_price" IS NULL OR "purchase_price" >= 0);

-- 관리번호는 빈 문자열 금지
ALTER TABLE "assets"
  ADD CONSTRAINT "ck_assets_asset_no_not_blank"
  CHECK (btrim("asset_no") <> '');

-- 시리얼은 모르면 NULL. 빈 문자열을 넣으면 "모름"끼리 UNIQUE 충돌이 나므로 금지 (서비스에서 ''를 NULL로 변환)
ALTER TABLE "assets"
  ADD CONSTRAINT "ck_assets_serial_no_not_blank"
  CHECK ("serial_no" IS NULL OR btrim("serial_no") <> '');

-- ---------------------------------------------------------------
-- asset_status_histories
-- ---------------------------------------------------------------

-- 같은 상태로의 이력 금지
ALTER TABLE "asset_status_histories"
  ADD CONSTRAINT "ck_asset_status_histories_changed"
  CHECK ("from_status" IS NULL OR "from_status" <> "to_status");

-- 정정 이력이 자기 자신을 취소 대상으로 지정 금지
ALTER TABLE "asset_status_histories"
  ADD CONSTRAINT "ck_asset_status_histories_not_self_revert"
  CHECK ("reverts_id" IS NULL OR "reverts_id" <> "id");

-- 직접 처리(MANUAL)는 원본 문서가 없고, 그 외에는 원본 문서 id가 있음
ALTER TABLE "asset_status_histories"
  ADD CONSTRAINT "ck_asset_status_histories_source"
  CHECK (("source_type" = 'MANUAL') = ("source_id" IS NULL));

-- 재고 실사는 수량 품목 전용이라 자산 이력에는 쓸 수 없음
ALTER TABLE "asset_status_histories"
  ADD CONSTRAINT "ck_asset_status_histories_source_type"
  CHECK ("source_type" <> 'STOCK_COUNT');

-- ---------------------------------------------------------------
-- inventory_stocks / stock_movements
-- ---------------------------------------------------------------

-- 재고는 음수 불가
ALTER TABLE "inventory_stocks"
  ADD CONSTRAINT "ck_inventory_stocks_non_negative"
  CHECK ("quantity" >= 0);

-- 0개 이동 금지
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_non_zero"
  CHECK ("quantity_delta" <> 0);

-- 직접 처리(MANUAL)는 원본 문서가 없고, 그 외에는 원본 문서 id가 있음
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_source"
  CHECK (("source_type" = 'MANUAL') = ("source_id" IS NULL));

-- 사유와 원본 종류가 맞는 조합만 허용 (수량 품목은 렌탈 불가라 RENTAL_CONTRACT는 쓸 수 없음)
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_reason_source"
  CHECK (
    ("reason" = 'PURCHASE'                   AND "source_type" = 'PURCHASE') OR
    ("reason" IN ('SALE', 'SALE_RETURN')     AND "source_type" = 'SALES_ORDER') OR
    ("reason" = 'DISPOSAL'                   AND "source_type" = 'MANUAL') OR
    ("reason" = 'ADJUSTMENT'                 AND "source_type" IN ('STOCK_COUNT', 'MANUAL'))
  );

-- 사유와 방향(+/-) 일치 (실사 조정만 양방향)
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "ck_stock_movements_direction"
  CHECK (
    ("reason" IN ('PURCHASE', 'SALE_RETURN') AND "quantity_delta" > 0) OR
    ("reason" IN ('SALE', 'DISPOSAL')        AND "quantity_delta" < 0) OR
    ("reason" = 'ADJUSTMENT')
  );

-- ------------------------------------------------------------
-- [partner_constraints]
-- ------------------------------------------------------------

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
