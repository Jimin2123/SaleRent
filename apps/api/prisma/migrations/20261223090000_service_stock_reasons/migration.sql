-- 새 enum 값은 추가한 트랜잭션 안에서 쓸 수 없어, 이 값을 쓰는 CHECK는 다음 마이그레이션에서 바꾼다

-- AlterEnum
ALTER TYPE "history_source_type" ADD VALUE 'SERVICE_VISIT';

-- AlterEnum
ALTER TYPE "stock_movement_reason" ADD VALUE 'SERVICE_USE';
ALTER TYPE "stock_movement_reason" ADD VALUE 'SERVICE_USE_CANCEL';
