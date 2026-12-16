import * as path from 'path';
import { fileURLToPath } from 'url';

import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Env vars live in the monorepo root .env, not apps/api/.env.
config({ path: path.resolve(__dirname, '../../.env') });

export default defineConfig({
  schema: 'prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
