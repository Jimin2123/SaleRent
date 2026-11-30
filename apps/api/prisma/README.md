# Prisma 마이그레이션 작업 방법

CHECK 제약, 부분 UNIQUE 인덱스, `NULLS NOT DISTINCT` 인덱스는 Prisma 7 스키마로 표현할 수 없어서
`migration.sql`에 raw SQL로 직접 추가한다.

Prisma 7은 스키마에 없는 인덱스를 보면 다음 `migrate dev` 때 `DROP INDEX`를 만들어 낸다
([prisma/prisma#29289](https://github.com/prisma/prisma/issues/29289), Prisma 8에서 해결).
그대로 적용하면 "회사당 활성 OWNER는 한 명" 같은 규칙이 아무 경고 없이 사라진다.
그래서 마이그레이션은 아래 순서로만 만든다.

## 순서 (apps/api 폴더에서)

1. `.prisma` 파일 수정
2. `pnpm db:migrate:create --name <이름>` : SQL만 만들고 적용하지 않음
3. 새 `migration.sql` 확인
   - raw SQL이 필요하면 파일 맨 아래에 `-- raw-sql` 표시 줄을 넣고 그 아래에 작성
   - Prisma가 raw 객체를 지우는 `DROP INDEX` / `DROP CONSTRAINT`를 만들었으면 그 문장을 지움
4. `pnpm db:migrate:apply` : 검사 → 적용 → 클라이언트 생성

`db:migrate:apply`는 `scripts/check-migrations.mjs`를 먼저 실행한다. 이 스크립트는 `-- raw-sql` 아래에서
만든 객체를 이후 마이그레이션이 지우면 실패한다. 의도적으로 지우는 경우에는 DROP 문 바로 위 줄에
`-- allow-drop`을 붙인다.

`prisma migrate dev`를 옵션 없이 직접 실행하지 않는다. 검사 없이 바로 적용된다.

## 이미 로컬 DB에 테이블을 만들어 둔 경우

`20261130000000_init`이 첫 마이그레이션이다. 예전에 `db push`나 수동 SQL로 테이블을 만들어 두었다면
로컬 DB를 비우고 다시 적용한다 (운영 데이터가 없을 때만).

```bash
pnpm prisma migrate reset   # 로컬 DB의 모든 데이터 삭제
```
