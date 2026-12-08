#!/usr/bin/env node
// 스키마-마이그레이션 불일치 검사
//
// 마이그레이션을 모두 적용한 DB와 .prisma 스키마를 비교해서, 스키마만 바꾸고 마이그레이션을
// 만들지 않은 변경이 있으면 실패한다. `prisma migrate deploy` 다음에 실행한다.
//
// Prisma 7은 migration.sql의 `-- raw-sql` 아래에서 만든 인덱스·제약을 스키마에 없다고 보고
// DROP 문으로 내놓는다 (prisma/prisma#29289). 이 DROP은 불일치가 아니므로 무시한다.
//
// 사용: node scripts/check-schema-drift.mjs   (apps/api 폴더에서, DATABASE_URL 필요)

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(apiDir, 'prisma', 'migrations');

// `-- raw-sql` 아래에서 만든 객체 이름
const rawObjects = new Set();
for (const name of fs.readdirSync(migrationsDir)) {
  const file = path.join(migrationsDir, name, 'migration.sql');
  if (!fs.existsSync(file)) continue;
  const [, raw] = fs.readFileSync(file, 'utf8').split(/^--\s*raw-sql\b.*$/im);
  if (!raw) continue;
  for (const m of raw.matchAll(/(?:CREATE\s+(?:UNIQUE\s+)?INDEX|ADD\s+CONSTRAINT)\s+"([^"]+)"/gi)) {
    rawObjects.add(m[1]);
  }
}

const script = execFileSync(
  'pnpm',
  ['exec', 'prisma', 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma', '--script'],
  // prisma.config.ts의 dotenv 안내 문구가 stdout(SQL)에 섞이지 않게 끈다
  {
    cwd: apiDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, DOTENV_CONFIG_QUIET: 'true' },
  },
);

const DROP_RAW = /DROP\s+(?:INDEX|CONSTRAINT)\s+(?:IF\s+EXISTS\s+)?(?:"[^"]+"\.)?"([^"]+)"/i;
const drift = script
  .replace(/--.*$/gm, '')
  .split(';')
  .map((s) => s.trim())
  .filter((s) => s && !rawObjects.has(s.match(DROP_RAW)?.[1]));

if (drift.length) {
  console.error(`✗ 스키마와 마이그레이션이 다릅니다 (${drift.length}건). 마이그레이션을 추가하세요.\n`);
  for (const s of drift) console.error(`  ${s};\n`);
  process.exit(1);
}

console.log('✓ 스키마와 마이그레이션 일치');
