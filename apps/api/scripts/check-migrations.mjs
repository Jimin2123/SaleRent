#!/usr/bin/env node
// 마이그레이션 안전 검사
//
// Prisma 7은 CHECK 제약, 부분 UNIQUE 인덱스, NULLS NOT DISTINCT 인덱스를 스키마로 표현할 수 없어서
// 이런 객체는 migration.sql에 raw SQL로 직접 추가한다. 그런데 Prisma는 스키마에 없는 인덱스를 보면
// 다음 `migrate dev` 때 DROP INDEX를 만들어 낸다 (prisma/prisma#29289, Prisma 8에서 해결).
//
// 이 스크립트는 raw SQL로 만든 인덱스·제약을 이후 마이그레이션이 DROP하는지 검사한다.
// raw SQL은 migration.sql 안에서 `-- raw-sql` 표시 줄 아래에 둔다. 그 아래에서 CREATE INDEX /
// ADD CONSTRAINT로 만든 객체만 보호 대상이다 (Prisma가 만든 SQL에는 이 표시가 없다).
// 의도적으로 지우는 경우 DROP 문 바로 위 줄에 `-- allow-drop` 주석을 붙인다.
//
// 사용: node scripts/check-migrations.mjs   (apps/api 폴더에서)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(apiDir, 'prisma', 'migrations');

// SQL을 문장 단위로 나눈다. 주석은 지우되 `-- raw-sql`, `-- allow-drop` 표시는 기억한다
function statements(sql) {
  const lines = sql.split('\n');
  const out = [];
  let inRaw = false;
  let allowNext = false;
  let buf = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (/^--\s*raw-sql\b/i.test(line)) {
      inRaw = true;
      continue;
    }
    if (/^--\s*allow-drop\b/i.test(line)) {
      allowNext = true;
      continue;
    }
    const code = raw.replace(/--.*$/, '');
    if (!code.trim()) continue;
    buf += ' ' + code;
    if (code.includes(';')) {
      out.push({ text: buf.trim(), raw: inRaw, allowDrop: allowNext });
      buf = '';
      allowNext = false;
    }
  }
  if (buf.trim()) out.push({ text: buf.trim(), raw: inRaw, allowDrop: allowNext });
  return out;
}

const CREATE_INDEX = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"([^"]+)"/i;
const ADD_CONSTRAINT = /ADD\s+CONSTRAINT\s+"([^"]+)"/i;
const DROP_INDEX = /DROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?(?:"[^"]+"\.)?"([^"]+)"/gi;
const DROP_CONSTRAINT = /DROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?"([^"]+)"/gi;

if (!fs.existsSync(migrationsDir)) {
  console.error(`마이그레이션 폴더가 없습니다: ${migrationsDir}`);
  process.exit(1);
}

const migrations = fs
  .readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, 'migration.sql')))
  .map((d) => d.name)
  .sort();

// 이름 → 만든 마이그레이션 (raw 객체만)
const rawObjects = new Map();
const problems = [];

for (const name of migrations) {
  const sql = fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8');
  for (const stmt of statements(sql)) {
    if (stmt.raw) {
      const created = stmt.text.match(CREATE_INDEX)?.[1] ?? stmt.text.match(ADD_CONSTRAINT)?.[1];
      if (created) rawObjects.set(created, name);
    }

    for (const re of [DROP_INDEX, DROP_CONSTRAINT]) {
      for (const m of stmt.text.matchAll(re)) {
        const dropped = m[1];
        if (!rawObjects.has(dropped)) continue;
        if (stmt.allowDrop) {
          rawObjects.delete(dropped);
        } else {
          problems.push(
            `${name}/migration.sql: "${dropped}" 을(를) 지웁니다 (${rawObjects.get(dropped)}에서 raw SQL로 만든 객체).\n` +
              `    Prisma가 자동으로 만든 DROP이면 이 문장을 지우세요. 의도한 삭제라면 바로 위 줄에 \`-- allow-drop\`을 붙이세요.`,
          );
        }
      }
    }
  }
}

if (problems.length) {
  console.error(`✗ 마이그레이션 검사 실패 (${problems.length}건)\n`);
  for (const p of problems) console.error('  - ' + p + '\n');
  process.exit(1);
}

console.log(`✓ 마이그레이션 ${migrations.length}개 검사 통과 (raw SQL 객체 ${rawObjects.size}개 보호 중)`);
