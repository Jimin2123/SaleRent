/*
  Warnings:

  - You are about to drop the column `code` on the `partners` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "uk_partners_company_code";

-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "purchased_from_partner_id" UUID;

-- AlterTable
ALTER TABLE "partners" DROP COLUMN "code";

-- CreateIndex
CREATE INDEX "idx_assets_purchased_from_partner" ON "assets"("purchased_from_partner_id");

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "fk_assets_purchased_from_partner" FOREIGN KEY ("purchased_from_partner_id", "company_id") REFERENCES "partners"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
