import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(fileURLToPath(import.meta.url));
const envPath = join(rootDir, '.env');
if (existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const email = (process.argv[2] || '').trim();
if (!email) {
  console.error('Usage: node make-admin.mjs <user-email>');
  process.exit(1);
}

const dbPath = process.env.DATABASE_PATH?.trim()
  ? resolve(process.env.DATABASE_PATH.trim())
  : join(rootDir, 'data', 'vyora.sqlite');

const db = new DatabaseSync(dbPath);
try {
  const result = db
    .prepare("UPDATE users SET role = 'admin', staff_role = COALESCE(NULLIF(trim(staff_role), ''), 'super_admin'), updated_at = ? WHERE lower(email) = lower(?)")
    .run(new Date().toISOString(), email);
  console.log(result.changes === 1 ? `Done, admin enabled for ${email}` : `Email not found: ${email}`);
} finally {
  db.close();
}
