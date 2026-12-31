import { openConfiguredDatabase } from '../src/db/connect';
import { createReadOnlyDbGuard } from '../src/db/read-only-guard';

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes('--confirm');
  const cutoffMs = Date.now();

  const { db, dialect, targetDescription } = openConfiguredDatabase({
    readOnly: !confirm,
    allowBaselineSqlite: false
  });

  try {
    if (!confirm) {
      const { db: readOnlyDb, getStats } = createReadOnlyDbGuard(db);
      const countRow = await readOnlyDb.get<{ count: number | string }>(
        'SELECT COUNT(*) AS count FROM sessions WHERE expires_at <= ?',
        cutoffMs
      );
      const eligibleSessions = Number(countRow?.count ?? 0);
      console.info(
        JSON.stringify(
          {
            ok: true,
            mode: 'dry-run',
            target: targetDescription,
            dialect,
            cutoffMs,
            eligibleSessions,
            deletedSessions: 0,
            confirmRequired: '--confirm',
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
        'SELECT COUNT(*) AS count FROM sessions WHERE expires_at <= ?',
        cutoffMs
      );
      const eligibleSessions = Number(countRow?.count ?? 0);
      const deleted = await tx.run(
        'DELETE FROM sessions WHERE expires_at <= ?',
        cutoffMs
      );
      return {
        eligibleSessions,
        deletedSessions: Number(deleted.changes ?? 0)
      };
    });

    console.info(
      JSON.stringify(
        {
          ok: true,
          mode: 'execute',
          target: targetDescription,
          dialect,
          cutoffMs,
          eligibleSessions: result.eligibleSessions,
          deletedSessions: result.deletedSessions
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
    '[db:cleanup-expired-sessions] Failed:',
    error instanceof Error ? error.message : String(error)
  );
  process.exit(1);
});
