import { openConfiguredDatabase } from '../src/db/connect';
import { createReadOnlyDbGuard } from '../src/db/read-only-guard';

const ELIGIBLE_ADMIN_STAFF_ROLE_WHERE =
  "lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin') AND (staff_role IS NULL OR trim(staff_role) = '')";

interface EligibleAdminRow {
  id: string;
  email: string;
  role: string;
  staff_role: string | null;
}

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes('--confirm');

  const { db, dialect, targetDescription } = openConfiguredDatabase({
    readOnly: !confirm,
    allowBaselineSqlite: false
  });

  try {
    if (!confirm) {
      const { db: readOnlyDb, getStats } = createReadOnlyDbGuard(db);
      const eligibleRows = await readOnlyDb.all<EligibleAdminRow>(
        `SELECT id, email, role, staff_role
         FROM users
         WHERE ${ELIGIBLE_ADMIN_STAFF_ROLE_WHERE}
         ORDER BY created_at ASC`
      );
      console.info(
        JSON.stringify(
          {
            ok: true,
            mode: 'dry-run',
            target: targetDescription,
            dialect,
            eligibleUsers: eligibleRows.length,
            updatedUsers: 0,
            confirmRequired: '--confirm',
            preview: eligibleRows.map((row) => ({
              id: row.id,
              email: row.email,
              role: row.role,
              staffRole: row.staff_role
            })),
            readOnlyStats: getStats()
          },
          null,
          2
        )
      );
      return;
    }

    const result = await db.transaction(async (tx) => {
      const countRow = await tx.get<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM users WHERE ${ELIGIBLE_ADMIN_STAFF_ROLE_WHERE}`
      );
      const eligibleUsers = Number(countRow?.count ?? 0);
      const updated = await tx.run(
        `UPDATE users SET staff_role = 'super_admin' WHERE ${ELIGIBLE_ADMIN_STAFF_ROLE_WHERE}`
      );
      return {
        eligibleUsers,
        updatedUsers: Number(updated.changes ?? 0)
      };
    });

    console.info(
      JSON.stringify(
        {
          ok: true,
          mode: 'execute',
          target: targetDescription,
          dialect,
          eligibleUsers: result.eligibleUsers,
          updatedUsers: result.updatedUsers
        },
        null,
        2
      )
    );
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(
    '[db:backfill-staff-role] Failed:',
    error instanceof Error ? error.message : String(error)
  );
  process.exit(1);
});
