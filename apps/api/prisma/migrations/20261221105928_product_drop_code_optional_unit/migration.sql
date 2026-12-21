-- 품목 코드는 쓰지 않아서 없앤다 (#137)
-- DropIndex
DROP INDEX "uk_products_company_code";

-- 품목 코드 칸 제거, 단위는 선택
-- AlterTable
ALTER TABLE "products" DROP COLUMN "code",
ALTER COLUMN "unit" DROP NOT NULL;
