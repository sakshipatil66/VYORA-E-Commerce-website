import { randomBytes, randomUUID, scrypt as scryptCallback } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { openConfiguredDatabase } from '../src/db/connect';
import { createReadOnlyDbGuard } from '../src/db/read-only-guard';
import { ensurePostgresSchema } from '../src/db/schema-postgres';
import { ensureSqliteSchema } from '../src/db/schema-sqlite';

const scrypt = promisify(scryptCallback);

const ALL_SUPER_ADMIN_PERMISSIONS = [
  'view_overview', 'manage_products', 'manage_inventory', 'manage_categories',
  'manage_orders', 'manage_shipping', 'manage_returns', 'manage_refunds',
  'manage_customers', 'manage_coupons', 'view_reports', 'manage_notifications',
  'manage_staff', 'view_audit_logs', 'view_advanced_analytics', 'manage_reviews',
  'manage_banners', 'manage_seo', 'manage_campaigns', 'manage_cms',
  'manage_media', 'manage_contact', 'manage_settings'
];

const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
};

const parseFlag = (args: string[], prefix: string): string => {
  const match = args.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : '';
};

interface AdminCandidateRow {
  id: string;
  name: string;
  email: string;
  role: string;
  staff_role: string | null;
  is_active: number | null;
  created_at: string;
}

async function main() {
  const args = process.argv.slice(2);
  const argEmail = parseFlag(args, '--email=') || args.find((a) => !a.startsWith('--')) || '';
  const argName = parseFlag(args, '--name=') || 'Store Administrator';
  const passwordEnvName = parseFlag(args, '--password-env=') || 'ADMIN_INITIAL_PASSWORD';
  const demoteOthers = args.includes('--demote-others');
  const confirm = args.includes('--confirm');
  const confirmDemoteOthers = args.includes('--confirm-demote-others');
  const explicitDryRun = args.includes('--dry-run');
  const confirmBaseline = args.includes('--confirm-baseline');

  const { db, dialect, targetDescription, readEnv } = openConfiguredDatabase({
    allowBaselineSqlite: confirmBaseline,
    readOnly: explicitDryRun
  });

  const dryRun = explicitDryRun || (dialect === 'postgres' && !confirm);

  const email = (argEmail || readEnv('ADMIN_EMAIL')).trim().toLowerCase();
  if (!email || !email.includes('@')) {
    await db.close();
    throw new Error('Provide a valid admin email via --email=<address> or ADMIN_EMAIL.');
  }

  const password = readEnv(passwordEnvName) || readEnv('ADMIN_PASSWORD');
  const projectRoot = resolve(import.meta.dirname, '..');
  const backupDir = resolve(projectRoot, 'data', 'backups');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');

  try {
    if (dryRun) {
      const { db: readOnlyDb, getStats } = createReadOnlyDbGuard(db);
      const existingAdmins = await readOnlyDb.all<AdminCandidateRow>(
        "SELECT id, name, email, role, staff_role, is_active, created_at FROM users WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff') ORDER BY created_at ASC"
      );
      const targetRow = await readOnlyDb.get<{ id: string; role: string; staff_role: string | null; is_active: number | null }>(
        'SELECT id, role, staff_role, is_active FROM users WHERE LOWER(email) = LOWER(?)',
        email
      );
      const extraAdmins = existingAdmins.filter((a) => a.email.trim().toLowerCase() !== email);
      const extraAdminImpact: Array<{
        id: string;
        email: string;
        orders: number;
        sessions: number;
        auditLogs: number;
        inventoryLogs: number;
        loyaltyEntries: number;
        publications: number;
      }> = [];
      for (const admin of extraAdmins) {
        const countOf = async (sql: string) =>
          Number((await readOnlyDb.get<{ count: number | string }>(sql, admin.id))?.count ?? 0);
        extraAdminImpact.push({
          id: admin.id,
          email: admin.email,
          orders: await countOf('SELECT COUNT(*) AS count FROM orders WHERE user_id = ?'),
          sessions: await countOf('SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?'),
          auditLogs: await countOf('SELECT COUNT(*) AS count FROM audit_logs WHERE actor_id = ?'),
          inventoryLogs: await countOf('SELECT COUNT(*) AS count FROM inventory_logs WHERE admin_id = ?'),
          loyaltyEntries: await countOf('SELECT COUNT(*) AS count FROM loyalty_ledger WHERE actor_id = ?'),
          publications: await countOf('SELECT COUNT(*) AS count FROM cms_publication_history WHERE actor_id = ?')
        });
      }
      const wouldDeleteSessions = demoteOthers
        ? extraAdminImpact.reduce((sum, item) => sum + item.sessions, 0)
        : 0;
      console.info(JSON.stringify({
        ok: true,
        mode: 'dry-run',
        dialect,
        targetDescription,
        ensuredAdminEmail: email,
        wouldCreateAdmin: !targetRow,
        wouldUpdateAdmin: Boolean(targetRow),
        targetPasswordProvided: Boolean(password),
        demoteOthersRequested: demoteOthers,
        wouldDemoteOtherAdmins: demoteOthers ? extraAdminImpact.length : 0,
        wouldDeleteSessions,
        confirmRequired: dialect === 'postgres' ? '--confirm' : undefined,
        ...(demoteOthers && dialect === 'postgres'
          ? { demoteConfirmRequired: '--confirm-demote-others' }
          : {}),
        extraAdminsChecked: extraAdminImpact,
        existingAdminCount: existingAdmins.length,
        readOnlyStats: getStats()
      }, null, 2));
      return;
    }

    if (dialect === 'postgres' && demoteOthers && !confirmDemoteOthers) {
      throw new Error(
        'Refusing to disable existing PostgreSQL admins or delete their sessions without explicit --confirm-demote-others flag.'
      );
    }

    mkdirSync(backupDir, { recursive: true });
    if (dialect === 'postgres') {
      await ensurePostgresSchema(db);
    } else {
      await ensureSqliteSchema(db);
    }

    // Create a pre-change backup before modifying any admin state
    let backupArtifact = '';
    if (dialect === 'sqlite') {
      const match = /\(([^)]+)\)$/.exec(targetDescription);
      const sqlitePath = match ? match[1] : '';
      if (sqlitePath) {
        const outPath = resolve(backupDir, `vyora-admin-prechange-${stamp}.sqlite`);
        mkdirSync(dirname(outPath), { recursive: true });
        const ro = new DatabaseSync(sqlitePath, { readOnly: true });
        try {
          await backup(ro, outPath);
        } finally {
          ro.close();
        }
        const checkDb = new DatabaseSync(outPath, { readOnly: true });
        try {
          const check = checkDb.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
          if (check?.integrity_check !== 'ok') {
            throw new Error(`SQLite pre-change backup integrity check failed: ${JSON.stringify(check)}`);
          }
        } finally {
          checkDb.close();
        }
        backupArtifact = outPath;
      }
    } else {
      const snapshotUsers = await db.all<Record<string, unknown>>(
        "SELECT id, name, email, role, staff_role, permissions_json, is_active, created_at, updated_at FROM users WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff') ORDER BY created_at ASC"
      );
      const outPath = resolve(backupDir, `vyora-pg-admins-prechange-${stamp}.json`);
      writeFileSync(outPath, JSON.stringify({ capturedAt: new Date().toISOString(), admins: snapshotUsers }, null, 2));
      backupArtifact = outPath;
    }

    const existingAdmins = await db.all<AdminCandidateRow>(
      "SELECT id, name, email, role, staff_role, is_active, created_at FROM users WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff') ORDER BY created_at ASC"
    );

    const extraAdminDependencies: Array<{
      id: string;
      email: string;
      orders: number;
      auditLogs: number;
      inventoryLogs: number;
      loyaltyEntries: number;
      publications: number;
    }> = [];

    for (const admin of existingAdmins) {
      if (admin.email.trim().toLowerCase() === email) continue;
      const countOf = async (sql: string) => Number((await db.get<{ count: number | string }>(sql, admin.id))?.count ?? 0);
      extraAdminDependencies.push({
        id: admin.id,
        email: admin.email,
        orders: await countOf('SELECT COUNT(*) AS count FROM orders WHERE user_id = ?'),
        auditLogs: await countOf('SELECT COUNT(*) AS count FROM audit_logs WHERE actor_id = ?'),
        inventoryLogs: await countOf('SELECT COUNT(*) AS count FROM inventory_logs WHERE admin_id = ?'),
        loyaltyEntries: await countOf('SELECT COUNT(*) AS count FROM loyalty_ledger WHERE actor_id = ?'),
        publications: await countOf('SELECT COUNT(*) AS count FROM cms_publication_history WHERE actor_id = ?')
      });
    }

    const targetRow = await db.get<{ id: string; password_hash: string; role: string }>(
      'SELECT id, password_hash, role FROM users WHERE LOWER(email) = LOWER(?)',
      email
    );
    if (!targetRow && !password) {
      throw new Error(
        `Target admin ${email} does not exist yet. Provide password securely via ${passwordEnvName} or ADMIN_PASSWORD environment variable.`
      );
    }

    const now = new Date().toISOString();
    const nextPasswordHash = password ? await hashPassword(password) : targetRow!.password_hash;

    await db.transaction(async (tx) => {
      if (demoteOthers && extraAdminDependencies.length > 0) {
        for (const extra of extraAdminDependencies) {
          await tx.run(
            "UPDATE users SET role = 'disabled_admin', staff_role = '', permissions_json = '[]', is_active = 0, updated_at = ? WHERE id = ?",
            now,
            extra.id
          );
          await tx.run('DELETE FROM sessions WHERE user_id = ?', extra.id);
        }
      }

      if (targetRow) {
        await tx.run(
          `UPDATE users
           SET role = 'admin',
               staff_role = 'super_admin',
               permissions_json = ?,
               password_hash = ?,
               is_active = 1,
               updated_at = ?
           WHERE id = ?`,
          JSON.stringify(ALL_SUPER_ADMIN_PERMISSIONS),
          nextPasswordHash,
          now,
          targetRow.id
        );
      } else {
        await tx.run(
          `INSERT INTO users (
            id, name, email, phone, password_hash, role, staff_role, permissions_json,
            club_tier, addresses_json, is_active, created_at, updated_at
          ) VALUES (?, ?, ?, '', ?, 'admin', 'super_admin', ?, 'Platinum', '[]', 1, ?, ?)`,
          randomUUID(),
          argName,
          email,
          nextPasswordHash,
          JSON.stringify(ALL_SUPER_ADMIN_PERMISSIONS),
          now,
          now
        );
      }
    });

    const activeAdminsAfter = await db.all<{ id: string; email: string; role: string; staff_role: string | null; is_active: number | null }>(
      "SELECT id, email, role, staff_role, is_active FROM users WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff') AND COALESCE(is_active, 1) = 1 ORDER BY created_at ASC"
    );

    console.info(JSON.stringify({
      ok: true,
      targetDescription,
      backupArtifact,
      ensuredAdminEmail: email,
      demotedOtherAdmins: demoteOthers ? extraAdminDependencies.length : 0,
      extraAdminsChecked: extraAdminDependencies,
      activeAdminCount: activeAdminsAfter.length,
      activeAdmins: activeAdminsAfter.map((a) => ({
        id: a.id,
        email: a.email,
        role: a.role,
        staffRole: a.staff_role,
        isActive: a.is_active
      }))
    }, null, 2));
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('[db:admin:ensure] Failed:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
