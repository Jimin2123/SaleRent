-- CreateEnum
CREATE TYPE "login_fail_reason" AS ENUM ('UNKNOWN_EMAIL', 'WRONG_PASSWORD', 'LOCKED', 'USER_SUSPENDED', 'USER_WITHDRAWN');

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "failed_login_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "locked_until" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "login_histories" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "attempted_email" VARCHAR(255) NOT NULL,
    "provider" "auth_provider" NOT NULL,
    "success" BOOLEAN NOT NULL,
    "fail_reason" "login_fail_reason",
    "ip" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "family_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "company_id" UUID,
    "ip" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_login_histories_user_created" ON "login_histories"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_login_histories_created" ON "login_histories"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uk_refresh_tokens_token" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_user" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_company" ON "refresh_tokens"("company_id");

-- AddForeignKey
ALTER TABLE "login_histories" ADD CONSTRAINT "login_histories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ------------------------------------------------------------
-- 아래는 Prisma 스키마로 표현할 수 없는 제약 (CHECK)
-- ------------------------------------------------------------
-- raw-sql (이 표시 아래에서 만든 객체는 scripts/check-migrations.mjs가 DROP을 막는다)

-- 연속 실패 횟수는 음수 불가
ALTER TABLE "accounts"
  ADD CONSTRAINT "ck_accounts_failed_login_count"
  CHECK ("failed_login_count" >= 0);

-- 만료 시각은 발급 시각보다 뒤
ALTER TABLE "refresh_tokens"
  ADD CONSTRAINT "ck_refresh_tokens_expires"
  CHECK ("expires_at" > "created_at");

-- 성공이면 실패 사유 없음, 실패면 실패 사유 필수
ALTER TABLE "login_histories"
  ADD CONSTRAINT "ck_login_histories_fail_reason"
  CHECK ("success" = ("fail_reason" IS NULL));
