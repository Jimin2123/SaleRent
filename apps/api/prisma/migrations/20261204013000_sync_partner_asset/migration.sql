-- 스키마와 마이그레이션 차이 보정
-- d870053(Partner.code 제거)과 1f2f9e6(Asset.purchasedFromPartnerId 추가)은 .prisma만 바꾸고
-- 마이그레이션을 만들지 않아서, 20261130000000_init만 적용한 DB는 현재 스키마와 다르다.

-- DropIndex
DROP INDEX "uk_partners_company_code";

-- AlterTable
ALTER TABLE "partners" DROP COLUMN "code";

-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "purchased_from_partner_id" UUID;

-- CreateIndex
CREATE INDEX "idx_assets_purchased_from_partner" ON "assets"("purchased_from_partner_id");

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "fk_assets_purchased_from_partner" FOREIGN KEY ("purchased_from_partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
