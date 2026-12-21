-- 품목 단위를 정해진 목록으로 바꾼다 (#143)
-- CreateEnum
CREATE TYPE "product_unit" AS ENUM ('DEVICE', 'PIECE', 'BOX', 'SET', 'ROLL', 'PACK', 'REAM', 'TIME');

-- 있던 글자 단위는 맞는 값으로 옮기고, 비었거나 목록에 없으면 대(DEVICE)
-- AlterTable
ALTER TABLE "products"
  ALTER COLUMN "unit" TYPE "product_unit" USING (
    CASE btrim("unit")
      WHEN '개' THEN 'PIECE'
      WHEN '박스' THEN 'BOX'
      WHEN '세트' THEN 'SET'
      WHEN '롤' THEN 'ROLL'
      WHEN '팩' THEN 'PACK'
      WHEN '권' THEN 'REAM'
      WHEN '회' THEN 'TIME'
      ELSE 'DEVICE'
    END
  )::"product_unit",
  ALTER COLUMN "unit" SET DEFAULT 'DEVICE',
  ALTER COLUMN "unit" SET NOT NULL;
