-- CreateTable
CREATE TABLE "company_bank_accounts" (
    "id" UUID NOT NULL,
    "bank_name" VARCHAR(30) NOT NULL,
    "account_number" VARCHAR(30) NOT NULL,
    "account_holder" VARCHAR(50) NOT NULL,
    "alias" VARCHAR(50),
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "company_id" UUID NOT NULL,

    CONSTRAINT "company_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_company_bank_accounts_company" ON "company_bank_accounts"("company_id");

-- AddForeignKey
ALTER TABLE "company_bank_accounts" ADD CONSTRAINT "company_bank_accounts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- raw-sql

-- 기본 계좌는 회사에 하나 이하, 사용 중인 계좌만
ALTER TABLE "company_bank_accounts"
  ADD CONSTRAINT "ck_company_bank_accounts_primary_active"
  CHECK (NOT "is_primary" OR "is_active");

CREATE UNIQUE INDEX "uk_company_bank_accounts_primary"
  ON "company_bank_accounts" ("company_id")
  WHERE "is_primary";

-- 같은 계좌를 두 번 등록하지 못하게 함. 하이픈은 있어도 없어도 같은 번호
CREATE UNIQUE INDEX "uk_company_bank_accounts_number"
  ON "company_bank_accounts" ("company_id", "bank_name", (replace("account_number", '-', '')));
