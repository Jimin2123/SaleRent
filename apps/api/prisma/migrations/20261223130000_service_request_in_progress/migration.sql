-- 새 enum 값은 추가한 트랜잭션 안에서 쓸 수 없어, 이 값을 쓰는 CHECK는 다음 마이그레이션에서 바꾼다

-- AlterEnum
ALTER TYPE "service_request_status" ADD VALUE 'IN_PROGRESS' BEFORE 'DONE';
