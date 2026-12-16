-- raw-sql (이 표시 아래에서 만든 객체는 scripts/check-migrations.mjs가 DROP을 막는다)

-- 탈퇴하지 않은 사용자의 이메일은 대소문자 무시하고 중복 금지
-- 가입 때 앱에서도 확인하지만, 확인과 저장 사이에 끼어든 동시 가입은 이 인덱스가 막는다
-- 탈퇴한 사용자의 이메일로는 다시 가입할 수 있고, 이메일이 없는 사용자(NULL)는 여러 명 가능
CREATE UNIQUE INDEX "uk_users_active_email"
  ON "users" (lower("email"))
  WHERE "status" <> 'WITHDRAWN';
