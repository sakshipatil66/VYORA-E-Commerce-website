import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const EXISTING_35_SNAPSHOT_ROWS = [
  { id: 'vyo-fash-01', sku: 'VY-FASH-01', category: 'fashion', name: 'Kanjivaram Zari Crimson Bridal Saree' },
  { id: 'vyo-fash-07', sku: 'VY-FASH-07', category: 'fashion', name: 'Kashi Pure Katan Silk Banarasi Saree' },
  { id: 'vyo-fash-02', sku: 'VY-FASH-02', category: 'fashion', name: 'Chanderi Tissue Gold-Border Kurta Set' },
  { id: 'vyo-fash-03', sku: 'VY-FASH-03', category: 'fashion', name: 'Jaipur Zardozi Organza Bridal Lehenga' },
  { id: 'vyo-men-01', sku: 'VY-MEN-01', category: 'fashion', name: 'Rajputana Raw Silk Hand-Embroidered Sherwani' },
  { id: 'vyo-men-02', sku: 'VY-MEN-02', category: 'fashion', name: 'Jodhpur Bandhgala Jacquard Nehru Jacket' },
  { id: 'vyo-men-03', sku: 'VY-MEN-03', category: 'fashion', name: 'Lucknowi Chikankari Mulberry Silk Kurta Set' },
  { id: 'vyo-jewel-01', sku: 'VY-JEWEL-01', category: 'jewellery', name: 'Maharani Uncut Polki Emerald Choker' },
  { id: 'vyo-jewel-02', sku: 'VY-JEWEL-02', category: 'jewellery', name: 'Hyderabadi Nizami Baroque Pearl Jhumkas' },
  { id: 'vyo-jewel-03', sku: 'VY-JEWEL-03', category: 'jewellery', name: 'Navratna 925 Silver Royal Kada' },
  { id: 'vyo-beauty-01', sku: 'VY-BEAUTY-01', category: 'beauty', name: '24K Swarna Kumkumadi Night Elixir' },
  { id: 'vyo-beauty-02', sku: 'VY-BEAUTY-02', category: 'beauty', name: 'Kannauj Aged Assam Oudh Extrait de Parfum' },
  { id: 'vyo-beauty-03', sku: 'VY-BEAUTY-03', category: 'beauty', name: 'Pushkar Damask Rose & Vetiver Facial Mist' },
  { id: 'vyo-elec-01', sku: 'VY-ELEC-01', category: 'electronics', name: 'Malhar Teak & Brass Bluetooth Speaker' },
  { id: 'vyo-elec-02', sku: 'VY-ELEC-02', category: 'electronics', name: 'ChronoHeritage AMOLED Steel Smartwatch' },
  { id: 'vyo-elec-03', sku: 'VY-ELEC-03', category: 'electronics', name: 'Sangeet Hybrid ANC Studio Headphones' },
  { id: 'vyo-home-01', sku: 'VY-HOME-01', category: 'home', name: 'Moradabad Hand-Hammered Brass Urli' },
  { id: 'vyo-home-02', sku: 'VY-HOME-02', category: 'home', name: 'Jaipur Block-Print 600TC Cotton Dohar' },
  { id: 'vyo-home-03', sku: 'VY-HOME-03', category: 'home', name: 'Agra Pietra Dura Marble Inlay Accent Tray' },
  { id: 'vyo-foot-01', sku: 'VY-FOOT-01', category: 'footwear', name: 'Patiala Zari Embroidered Royal Mojaris' },
  { id: 'vyo-foot-02', sku: 'VY-FOOT-02', category: 'footwear', name: 'Kolhapuri Hand-Braided Tan Heritage Chappals' },
  { id: 'vyo-foot-03', sku: 'VY-FOOT-03', category: 'footwear', name: 'Amritsari Tilla Mirror-Work Bridal Juttis' },
  { id: 'vyo-bags-01', sku: 'VY-BAGS-01', category: 'bags', name: 'Royal Bengal Leather Duffle Bag' },
  { id: 'vyo-bags-02', sku: 'VY-BAGS-02', category: 'bags', name: 'Banarasi Brocade Bridal Zari Potli' },
  { id: 'vyo-bags-03', sku: 'VY-BAGS-03', category: 'bags', name: 'Jodhpur Saddle-Stitched Leather Laptop Messenger' },
  { id: 'vyo-toys-01', sku: 'VY-TOYS-01', category: 'toys', name: 'Channapatna Lacquerware Heritage Toy Train' },
  { id: 'vyo-toys-02', sku: 'VY-TOYS-02', category: 'toys', name: 'Saharanpur Sheesham & Boxwood Chess Set' },
  { id: 'vyo-stat-01', sku: 'VY-STAT-01', category: 'stationery', name: 'Sanganer Handmade Deckle-Edge Leather Journal' },
  { id: 'vyo-stat-02', sku: 'VY-STAT-02', category: 'stationery', name: 'Mysore Brass & Lacquer Fountain Pen Gift Set' },
  { id: 'vyo-fit-01', sku: 'VY-FIT-01', category: 'fitness', name: 'Organic Cork & Natural Rubber Yoga Mat' },
  { id: 'vyo-fit-02', sku: 'VY-FIT-02', category: 'fitness', name: 'Hammered Kansa Bronze Meditation Singing Bowl' },
  { id: 'vyo-ess-01', sku: 'VY-ESS-01', category: 'essentials', name: 'A2 Gir Cow Bilona Ashwagandha Cultured Ghee' },
  { id: 'vyo-ess-02', sku: 'VY-ESS-02', category: 'essentials', name: 'Pampore GI-Tagged Grade-A1 Mongra Saffron' },
  { id: 'vyo-gift-01', sku: 'VY-GIFT-01', category: 'gifting', name: 'The Royal Shahi Brass Keepsake Trunk' },
  { id: 'vyo-gift-02', sku: 'VY-GIFT-02', category: 'gifting', name: 'Artisanal Darjeeling First Flush Tea & Brass Infuser Box' }
];

const EXPECTED_ARCHIVED_IDS = [
  'vyo-essen-01',
  'vyo-essen-04',
  'vyo-elec-06',
  'vyo-hist-fash-07',
  'vyo-hist-bags-01',
  'vyo-hist-fit-01',
  'vyo-hist-home-01',
  'vyo-hist-home-02'
].sort();

const runTsxJson = (script, extraEnv = {}) => {
  const result = spawnSync(process.execPath, [tsxCli, '-e', script], {
    cwd: projectRoot,
    env: {
      ...process.env,
      ...extraEnv
    },
    encoding: 'utf8'
  });
  if (result.status !== 0) {
    throw new Error(`tsx exited with ${result.status}: ${result.stderr || result.stdout}`);
  }
  const lines = result.stdout.trim().split('\n').filter(Boolean);
  return JSON.parse(lines[lines.length - 1]);
};

const runCliArgs = (args, extraEnv = {}) => {
  return spawnSync(process.execPath, [tsxCli, 'scripts/sync-historical-catalog-stage3.ts', ...args], {
    cwd: projectRoot,
    env: {
      ...process.env,
      ...extraEnv
    },
    encoding: 'utf8'
  });
};

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const seedTempRecoverySqliteFn = (options = {}) => {
  const usersCount = options.usersCount ?? 11;
  const ordersCount = options.ordersCount ?? 14;
  const productRows = options.productRows ?? EXISTING_35_SNAPSHOT_ROWS;
  return `
    async function seedTempRecoverySqlite(dbPath) {
      const db = createSqliteAdapter({ databasePath: dbPath });
      await ensureSqliteSchema(db);
      for (const cat of ORDERED_CATEGORIES) {
        await db.run(
          'INSERT INTO categories (id, label, description, image) VALUES (?, ?, ?, ?)',
          cat.id, cat.label, cat.description, cat.bannerImage
        );
      }
      const existingRows = ${JSON.stringify(productRows)};
      for (let i = 0; i < existingRows.length; i++) {
        const p = existingRows[i];
        const payload = {
          id: p.id,
          name: p.name,
          brand: 'Vyora Live Neon',
          category: p.category,
          subCategory: 'Heritage Selection',
          tagline: 'Existing Neon item ' + p.id,
          description: 'Preserved live Neon catalog item ' + p.name,
          originalPrice: 5000 + i * 100,
          discountPrice: 4000 + i * 100,
          discountPercent: 20,
          rating: 4.8,
          reviewCount: 10 + i,
          images: ['/assets/hero/hero_royal_couture_1793694603599.jpg'],
          primaryImage: '/assets/hero/hero_royal_couture_1793694603599.jpg',
          highlights: ['Preserved original Neon record'],
          inStock: true,
          stockQuantity: 15 + i,
          sku: p.sku,
          isActive: true,
          lowStockThreshold: 10,
          updatedAt: '2026-12-01T00:00:00.000Z'
        };
        await db.run(
          'INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          p.id, p.category, p.name, payload.discountPrice, payload.stockQuantity, p.sku, 1, 10, payload.updatedAt, JSON.stringify(payload)
        );
      }
      for (let u = 1; u <= ${usersCount}; u++) {
        await db.run(
          'INSERT INTO users (id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
          'user-' + u, 'User ' + u, 'user' + u + '@vyora.test', '90000000' + String(u).padStart(2, '0'), 'hash', u === 1 ? 'super_admin' : 'customer'
        );
      }
      for (let o = 1; o <= ${ordersCount}; o++) {
        await db.run(
          'INSERT INTO orders (id, user_id, status, data_json) VALUES (?, ?, ?, ?)',
          'ORD-' + o, 'user-1', 'delivered', JSON.stringify({ id: 'ORD-' + o, items: [{ productId: existingRows[0]?.id || 'vyo-fash-01', quantity: 1 }] })
        );
      }
      await db.close();
    }
  `;
};

test('CLI guardrails enforce explicit flags, endpoint match, dry-run default, and secret redaction', () => {
  // 1. Conflicting --dry-run and --apply
  const conflictRes = runCliArgs(['--dry-run', '--apply']);
  assert.notEqual(conflictRes.status, 0);
  assert.match(conflictRes.stderr, /Cannot specify both --dry-run and --apply/);

  // 2. --apply cannot rely on env vars alone (must pass explicit CLI flags)
  const missingBranchFlag = runCliArgs(
    ['--apply', '--expected-endpoint=ep-recovery-123.us-east-2.aws.neon.tech'],
    {
      DATABASE_URL: 'postgresql://vyora_admin:SuperSecretPass@ep-recovery-123.us-east-2.aws.neon.tech/neondb?sslmode=require',
      VYORA_SYNC_TARGET_BRANCH: 'pre-stage3-backup-2026-12-16'
    }
  );
  assert.notEqual(missingBranchFlag.status, 0);
  assert.match(missingBranchFlag.stderr, /--apply requires explicit CLI flag --confirm-branch=pre-stage3-backup-2026-12-16/);
  assert.doesNotMatch(missingBranchFlag.stderr, /SuperSecretPass/);

  const missingEndpointFlag = runCliArgs(
    ['--apply', '--confirm-branch=pre-stage3-backup-2026-12-16', '--expected-db=neondb'],
    {
      DATABASE_URL: 'postgresql://vyora_admin:SuperSecretPass@ep-recovery-123.us-east-2.aws.neon.tech/neondb?sslmode=require',
      VYORA_EXPECTED_PG_HOST: 'ep-recovery-123.us-east-2.aws.neon.tech'
    }
  );
  assert.notEqual(missingEndpointFlag.status, 0);
  assert.match(missingEndpointFlag.stderr, /--apply requires explicit CLI flag --expected-endpoint=/);
  assert.doesNotMatch(missingEndpointFlag.stderr, /SuperSecretPass/);

  const missingDbFlag = runCliArgs(
    [
      '--apply',
      '--confirm-branch=pre-stage3-backup-2026-12-16',
      '--expected-endpoint=ep-recovery-123.us-east-2.aws.neon.tech'
    ],
    {
      DATABASE_URL: 'postgresql://vyora_admin:SuperSecretPass@ep-recovery-123.us-east-2.aws.neon.tech/neondb?sslmode=require',
      VYORA_EXPECTED_PG_DB: 'neondb'
    }
  );
  assert.notEqual(missingDbFlag.status, 0);
  assert.match(missingDbFlag.stderr, /--apply requires explicit CLI flag --expected-db=/);
  assert.doesNotMatch(missingDbFlag.stderr, /SuperSecretPass/);

  // --post-sync-check must NEVER combine with --apply
  const postSyncApplyConflict = runCliArgs(['--apply', '--post-sync-check']);
  assert.notEqual(postSyncApplyConflict.status, 0);
  assert.match(postSyncApplyConflict.stderr, /--post-sync-check is strictly read-only and cannot be combined with --apply/);

  // 3. Programmatic endpoint/db/prod-host/branch/TLS guardrails + credential redaction
  const guardReport = runTsxJson(`
    import { validatePostgresTargetSafety, redactSecrets } from './scripts/sync-historical-catalog-stage3.ts';
    const failures = {};
    const expectFail = (label, fn) => {
      try {
        fn();
        failures[label] = 'expected failure';
      } catch (err) {
        failures[label] = err.message;
      }
    };
    expectFail('wrong_branch', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-rec.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'main',
      expectedEndpoint: 'ep-rec.aws.neon.tech',
      expectedDatabase: 'neondb'
    }));
    expectFail('endpoint_mismatch', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-prod-main.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-recovery-branch.aws.neon.tech',
      expectedDatabase: 'neondb'
    }));
    expectFail('missing_expected_db', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-recovery.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-recovery.aws.neon.tech',
      expectedDatabase: ''
    }));
    expectFail('wrong_expected_db', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-recovery.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-recovery.aws.neon.tech',
      expectedDatabase: 'vyora_prod'
    }));
    expectFail('known_prod_host', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-alpha-999.us-east-2.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-alpha-999.us-east-2.aws.neon.tech',
      expectedDatabase: 'neondb',
      forbiddenProductionHosts: ['ep-alpha-999.us-east-2.aws.neon.tech']
    }));
    expectFail('prod_labeled_host', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-vyora-prod-123.us-east-2.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-vyora-prod-123.us-east-2.aws.neon.tech',
      expectedDatabase: 'neondb'
    }));
    expectFail('ssl_disabled', () => validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-recovery.aws.neon.tech/neondb?sslmode=disable',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-recovery.aws.neon.tech',
      expectedDatabase: 'neondb'
    }));
    const okTarget = validatePostgresTargetSafety({
      databaseUrl: 'postgresql://u:sec@ep-recovery.aws.neon.tech/neondb?sslmode=require',
      confirmBranch: 'pre-stage3-backup-2026-12-16',
      expectedEndpoint: 'ep-recovery.aws.neon.tech',
      expectedDatabase: 'neondb',
      forbiddenProductionHosts: ['ep-live-main.aws.neon.tech']
    });
    const redacted = redactSecrets('connect failed postgres://admin:TopSecret99@ep-rec.aws.neon.tech/neondb?password=abc Bearer tok_123');
    console.log(JSON.stringify({ failures, okTarget, redacted }));
  `);

  assert.equal(guardReport.okTarget.targetHost, 'ep-recovery.aws.neon.tech');
  assert.equal(guardReport.okTarget.databaseName, 'neondb');
  assert.equal(guardReport.okTarget.productionHostCheckPerformed, true);
  assert.match(guardReport.failures.wrong_branch, /Target branch confirmation mismatch/);
  assert.match(guardReport.failures.endpoint_mismatch, /does not match expected recovery endpoint/);
  assert.match(guardReport.failures.missing_expected_db, /Explicit expected database name is required/);
  assert.match(guardReport.failures.wrong_expected_db, /PostgreSQL database mismatch/);
  assert.match(guardReport.failures.known_prod_host, /known production endpoint/);
  assert.match(guardReport.failures.prod_labeled_host, /production-labeled endpoint/);
  assert.match(guardReport.failures.ssl_disabled, /Refusing non-TLS PostgreSQL connection/);
  assert.doesNotMatch(guardReport.redacted, /TopSecret99|abc|tok_123/);
  assert.match(guardReport.redacted, /postgres:\/\/\*\*\*@ep-rec\.aws\.neon\.tech/);

  // 4. Offline CLI --snapshot defaults to dry-run without any DB connection
  const snapshotDir = join(tmpdir(), `vyora-stage3-snap-${process.pid}`);
  mkdirSync(snapshotDir, { recursive: true });
  const snapshotPath = join(snapshotDir, 'neon-snapshot.json');
  try {
    writeFileSync(
      snapshotPath,
      JSON.stringify({
        usersCount: 11,
        ordersCount: 14,
        products: EXISTING_35_SNAPSHOT_ROWS.map((p, idx) => ({
          id: p.id,
          category: p.category,
          name: p.name,
          price: 1000 + idx,
          stock: 10,
          sku: p.sku,
          is_active: 1,
          low_stock_threshold: 10,
          updated_at: '2026-12-01T00:00:00.000Z',
          data_json: JSON.stringify({ id: p.id, name: p.name, category: p.category })
        }))
      })
    );

    const cliDryRun = runCliArgs([`--snapshot=${snapshotPath}`], { DATABASE_URL: '' });
    assert.equal(cliDryRun.status, 0, cliDryRun.stderr);
    const parsed = JSON.parse(cliDryRun.stdout);
    assert.equal(parsed.mode, 'dry-run');
    assert.equal(parsed.targetSource, 'offline-snapshot');
    assert.equal(parsed.planSummary.directInsertCount, 79);
    assert.equal(parsed.planSummary.remappedInsertCount, 33);
    assert.equal(parsed.planSummary.totalPlannedInserts, 112);
    assert.equal(parsed.planSummary.archivedInsertCount, 8);
    assert.equal(parsed.planSummary.activeInsertCount, 104);
    assert.equal(parsed.planSummary.expectedFinalProductCount, 147);
    assert.equal(parsed.appliedCounts, null);
    assert.equal(parsed.insertedIds.length, 112);
    assert.equal(parsed.preservedExistingIds.length, 35);
    assert.deepEqual(
      parsed.archivedInsertedIds.map((x) => x.targetId).sort(),
      EXPECTED_ARCHIVED_IDS
    );
    assert.equal(parsed.referenceAudit.rewrittenCount, 15);
    assert.equal(parsed.referenceAudit.totalReferencesChecked, 15);
    assert.equal(parsed.referenceAudit.danglingMissingTargetCount, 0);
    assert.equal(parsed.referenceAudit.resolvesToDifferentProductCount, 0);
    assert.equal(
      parsed.referenceAudit.items.every(
        (item) =>
          item.resolutionStatus === 'resolves_to_direct_historical_product' &&
          item.referencedId.startsWith('vyo-hist-') &&
          item.resolvedTargetId === item.referencedId
      ),
      true
    );
    assert.equal(parsed.rollbackPlan.expectedPostRollbackProductCount, 35);
    assert.equal(parsed.targetVerification.branchIdentityIndependentlyVerified, false);
    assert.match(parsed.rollbackPlan.precheckSql, /payment_intents/);
    assert.match(parsed.rollbackPlan.precheckSql, /frequentlyBoughtTogetherIds/);
    assert.match(parsed.rollbackPlan.precheckSql, /pg_input_is_valid/);
  } finally {
    rmSync(snapshotDir, { recursive: true, force: true });
  }
});

test('dry-run, baseline fingerprint mismatch, and duplicate case-insensitive SKU pre-flight checks abort cleanly with zero writes', () => {
  const dbPath = join(tmpdir(), `vyora-stage3-preflight-${process.pid}.sqlite`);
  cleanupSqliteFiles(dbPath);

  try {
    const out = runTsxJson(`
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { ORDERED_CATEGORIES } from './src/data/categories.ts';
      import { runStage3HistoricalCatalogSync } from './scripts/sync-historical-catalog-stage3.ts';

      ${seedTempRecoverySqliteFn()}

      (async () => {
        await seedTempRecoverySqlite(${JSON.stringify(dbPath)});
        const db = createSqliteAdapter({ databasePath: ${JSON.stringify(dbPath)} });

        // 1. Default dry-run leaves DB untouched at 35
        const dryReport = await runStage3HistoricalCatalogSync({ db });
        const afterDryCount = Number((await db.get('SELECT COUNT(*) AS count FROM products')).count);

        // 2a. Direct pre-flight case-insensitive SKU uniqueness check
        const { prepareSyncProductRecords, verifyIdAndCaseInsensitiveSkuUniqueness } = await import('./scripts/sync-historical-catalog-stage3.ts');
        const { buildAdditiveSyncPlan } = await import('./src/data/historicalCatalogSync.ts');
        const { INITIAL_PRODUCTS } = await import('./src/data/products.ts');
        const baseRows = await db.all('SELECT id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY id ASC');
        const cleanPlan = buildAdditiveSyncPlan(
          baseRows.map((r) => ({ id: r.id, sku: r.sku, name: r.name })),
          ORDERED_CATEGORIES.map((c) => c.id)
        );
        const prepared = prepareSyncProductRecords(cleanPlan, INITIAL_PRODUCTS, '2026-12-16T05:00:00.000Z');
        const mutatedRows = baseRows.map((r) => (r.id === 'vyo-gift-02' ? { ...r, sku: 'vy-bags-04' } : r));
        let preflightSkuMsg = '';
        try {
          verifyIdAndCaseInsensitiveSkuUniqueness(mutatedRows, prepared);
        } catch (err) {
          preflightSkuMsg = err.message;
        }

        // 2b. Full sync aborts cleanly with 0 writes when existing row SKU collides with a historical item
        const origRow = await db.get('SELECT id, sku, data_json FROM products WHERE id = ?', 'vyo-gift-02');
        await db.run('UPDATE products SET sku = ? WHERE id = ?', 'vy-bags-04', 'vyo-gift-02');
        let skuAbortMsg = '';
        try {
          await runStage3HistoricalCatalogSync({ apply: true, db });
        } catch (err) {
          skuAbortMsg = err.message;
        }
        const afterSkuAbortCount = Number((await db.get('SELECT COUNT(*) AS count FROM products')).count);
        await db.run('UPDATE products SET sku = ? WHERE id = ?', origRow.sku, 'vyo-gift-02');

        // 3. Fingerprint mismatch tests: wrong orders count, wrong users count, existing vyo-hist-*, wrong products count
        await db.run('DELETE FROM orders WHERE id = ?', 'ORD-14');
        let ordersAbortMsg = '';
        try {
          await runStage3HistoricalCatalogSync({ apply: true, db });
        } catch (err) {
          ordersAbortMsg = err.message;
        }
        await db.run('INSERT INTO orders (id, user_id, status, data_json) VALUES (?, ?, ?, ?)', 'ORD-14', 'user-1', 'delivered', '{}');

        await db.run('DELETE FROM users WHERE id = ?', 'user-11');
        let usersAbortMsg = '';
        try {
          await runStage3HistoricalCatalogSync({ apply: true, db });
        } catch (err) {
          usersAbortMsg = err.message;
        }
        await db.run('INSERT INTO users (id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)', 'user-11', 'User 11', 'user11@vyora.test', '9000000011', 'hash', 'customer');

        await db.run('DELETE FROM products WHERE id = ?', 'vyo-gift-02');
        let productsAbortMsg = '';
        try {
          await runStage3HistoricalCatalogSync({ apply: true, db });
        } catch (err) {
          productsAbortMsg = err.message;
        }

        await db.close();
        console.log(JSON.stringify({
          dryMode: dryReport.mode,
          dryPlanned: dryReport.planSummary.totalPlannedInserts,
          afterDryCount,
          preflightSkuMsg,
          skuAbortMsg,
          afterSkuAbortCount,
          ordersAbortMsg,
          usersAbortMsg,
          productsAbortMsg
        }));
      })().catch((err) => { console.error(err); process.exit(1); });
    `);

    assert.equal(out.dryMode, 'dry-run');
    assert.equal(out.dryPlanned, 112);
    assert.equal(out.afterDryCount, 35);
    assert.match(out.preflightSkuMsg, /Pre-flight uniqueness check aborted.*VY-BAGS-04/i);
    assert.match(out.skuAbortMsg, /Unexpected additive sync plan counts/i);
    assert.equal(out.afterSkuAbortCount, 35);
    assert.match(out.ordersAbortMsg, /orders=13 \(expected 14\)/);
    assert.match(out.usersAbortMsg, /users=10 \(expected 11\)/);
    assert.match(out.productsAbortMsg, /products=34 \(expected 35\)/);
  } finally {
    cleanupSqliteFiles(dbPath);
  }
});

test('apply preserves all 35 original rows, inserts 79 direct + 33 remapped, archives 8 overlaps, audits FBT references, and is idempotent', () => {
  const dbPath = join(tmpdir(), `vyora-stage3-apply-${process.pid}.sqlite`);
  cleanupSqliteFiles(dbPath);

  try {
    const out = runTsxJson(`
      import { createHash } from 'node:crypto';
      import { isDeepStrictEqual } from 'node:util';
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { ORDERED_CATEGORIES } from './src/data/categories.ts';
      import { INITIAL_PRODUCTS } from './src/data/products.ts';
      import { runStage3HistoricalCatalogSync } from './scripts/sync-historical-catalog-stage3.ts';

      ${seedTempRecoverySqliteFn()}

      (async () => {
        await seedTempRecoverySqlite(${JSON.stringify(dbPath)});
        const db = createSqliteAdapter({ databasePath: ${JSON.stringify(dbPath)} });

        const preRows = await db.all('SELECT * FROM products ORDER BY id ASC');
        const preHashes = Object.fromEntries(preRows.map((r) => [
          r.id,
          createHash('sha256').update(JSON.stringify(r)).digest('hex')
        ]));

        const applyReport = await runStage3HistoricalCatalogSync({
          apply: true,
          db,
          batchTimestamp: '2026-12-16T05:00:00.000Z'
        });

        const postRows = await db.all('SELECT * FROM products ORDER BY id ASC');
        const postById = new Map(postRows.map((r) => [r.id, r]));

        // Verify 35 original rows untouched byte-for-byte
        let originalPreserved = 0;
        for (const [id, hash] of Object.entries(preHashes)) {
          const postHash = createHash('sha256').update(JSON.stringify(postById.get(id))).digest('hex');
          if (postHash === hash) originalPreserved += 1;
        }

        // Verify all 33 remapped rows have matching SQL + JSON fields and preserve source metadata (with FBT IDs remapped to vyo-hist-*)
        const sourceById = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p]));
        const remappedFbtMap = new Map(
          applyReport.remappedInsertedIds.map((r) => [r.originalHistoricalId, r.targetId])
        );
        let remappedFieldsIntact = 0;
        for (const remapped of applyReport.remappedInsertedIds) {
          const row = postById.get(remapped.targetId);
          const parsed = JSON.parse(row.data_json);
          const source = sourceById.get(remapped.originalHistoricalId);
          const expectedFbt = Array.isArray(source.frequentlyBoughtTogetherIds)
            ? source.frequentlyBoughtTogetherIds.map((id) => remappedFbtMap.get(id) ?? id)
            : undefined;
          const sqlJsonMatch =
            row.id === remapped.targetId &&
            parsed.id === remapped.targetId &&
            row.sku === remapped.targetSku &&
            parsed.sku === remapped.targetSku &&
            Number(row.is_active) === (remapped.isActive ? 1 : 0) &&
            Boolean(parsed.isActive) === remapped.isActive;
          const imagesMatch =
            parsed.primaryImage === source.primaryImage &&
            isDeepStrictEqual(parsed.images, source.images) &&
            isDeepStrictEqual(parsed.colorImages, source.colorImages);
          const metaMatch =
            parsed.description === source.description &&
            isDeepStrictEqual(parsed.colors, source.colors) &&
            isDeepStrictEqual(parsed.sizes, source.sizes) &&
            isDeepStrictEqual(parsed.highlights, source.highlights) &&
            isDeepStrictEqual(parsed.qaList, source.qaList) &&
            isDeepStrictEqual(parsed.frequentlyBoughtTogetherIds, expectedFbt);
          if (sqlJsonMatch && imagesMatch && metaMatch) remappedFieldsIntact += 1;
        }

        // Verify archived rows
        const archivedRows = postRows
          .filter((r) => Number(r.is_active) === 0)
          .map((r) => ({ id: r.id, jsonIsActive: JSON.parse(r.data_json).isActive }))
          .sort((a, b) => a.id.localeCompare(b.id));

        // Re-running default strict apply on 147-row DB must abort
        let secondStrictApplyMsg = '';
        try {
          await runStage3HistoricalCatalogSync({ apply: true, db });
        } catch (err) {
          secondStrictApplyMsg = err.message;
        }

        // Safe strictly read-only --post-sync-check inspects 147-row DB cleanly
        const postSyncCheckClean = await runStage3HistoricalCatalogSync({
          apply: false,
          postSyncCheck: true,
          db
        });

        // postSyncCheck combined with apply must throw
        let postSyncApplyError = '';
        try {
          await runStage3HistoricalCatalogSync({ apply: true, postSyncCheck: true, db });
        } catch (err) {
          postSyncApplyError = err.message;
        }

        // Simulate unexpected drift on 147-row DB: activate an approved archived item and verify postSyncCheck flags it without writes
        await db.run('UPDATE products SET is_active = 1 WHERE id = ?', 'vyo-essen-01');
        const postSyncCheckDrift = await runStage3HistoricalCatalogSync({
          apply: false,
          postSyncCheck: true,
          db
        });
        await db.run('UPDATE products SET is_active = 0 WHERE id = ?', 'vyo-essen-01');

        // Idempotency pass must plan 0 inserts & keep 147 rows unchanged
        const idempotentReport = await runStage3HistoricalCatalogSync({
          apply: true,
          db,
          testHooks: { allowNonBaselineIdempotencyPass: true }
        });

        await db.close();
        console.log(JSON.stringify({
          applyReport: {
            mode: applyReport.mode,
            planSummary: applyReport.planSummary,
            appliedCounts: applyReport.appliedCounts,
            targetVerification: applyReport.targetVerification,
            referenceAuditSummary: {
              total: applyReport.referenceAudit.totalReferencesChecked,
              dangling: applyReport.referenceAudit.danglingMissingTargetCount,
              different: applyReport.referenceAudit.resolvesToDifferentProductCount,
              rewritten: applyReport.referenceAudit.rewrittenCount
            }
          },
          postCount: postRows.length,
          originalPreserved,
          remappedFieldsIntact,
          archivedRows,
          secondStrictApplyMsg,
          postSyncCheckClean: {
            ok: postSyncCheckClean.ok,
            mode: postSyncCheckClean.mode,
            postSyncCheck: postSyncCheckClean.postSyncCheck,
            planned: postSyncCheckClean.planSummary.totalPlannedInserts,
            audit: postSyncCheckClean.postSyncAudit
          },
          postSyncApplyError,
          postSyncCheckDrift: {
            ok: postSyncCheckDrift.ok,
            audit: postSyncCheckDrift.postSyncAudit
          },
          idempotentPlanned: idempotentReport.planSummary.totalPlannedInserts,
          idempotentSkipped: idempotentReport.planSummary.skippedAlreadyPresentCount,
          idempotentFinalCount: idempotentReport.appliedCounts.finalProductCount
        }));
      })().catch((err) => { console.error(err); process.exit(1); });
    `);

    assert.equal(out.applyReport.mode, 'apply');
    assert.equal(out.applyReport.planSummary.directInsertCount, 79);
    assert.equal(out.applyReport.planSummary.remappedInsertCount, 33);
    assert.equal(out.applyReport.planSummary.totalPlannedInserts, 112);
    assert.deepEqual(out.applyReport.appliedCounts, {
      productsInserted: 112,
      categoriesInserted: 0,
      finalProductCount: 147,
      finalActiveCount: 139,
      finalArchivedCount: 8,
      originalRowsPreservedCount: 35
    });
    assert.equal(out.applyReport.targetVerification.branchIdentityIndependentlyVerified, false);
    assert.equal(out.postCount, 147);
    assert.equal(out.originalPreserved, 35);
    assert.equal(out.remappedFieldsIntact, 33);
    assert.deepEqual(
      out.archivedRows.map((r) => r.id),
      EXPECTED_ARCHIVED_IDS
    );
    assert.equal(
      out.archivedRows.every((r) => r.jsonIsActive === false),
      true
    );
    assert.equal(out.applyReport.referenceAuditSummary.total, 15);
    assert.equal(out.applyReport.referenceAuditSummary.dangling, 0);
    assert.equal(out.applyReport.referenceAuditSummary.different, 0);
    assert.equal(out.applyReport.referenceAuditSummary.rewritten, 15);
    assert.match(out.secondStrictApplyMsg, /products=147 \(expected 35\)/);
    assert.equal(out.postSyncCheckClean.ok, true);
    assert.equal(out.postSyncCheckClean.mode, 'dry-run');
    assert.equal(out.postSyncCheckClean.postSyncCheck, true);
    assert.equal(out.postSyncCheckClean.planned, 0);
    assert.equal(out.postSyncCheckClean.audit.clean, true);
    assert.equal(out.postSyncCheckClean.audit.unexpectedChangesDetected, false);
    assert.equal(out.postSyncCheckClean.audit.alreadyPresentHistoricalCount, 112);
    assert.equal(out.postSyncCheckClean.audit.verifiedArchivedCount, 8);
    assert.equal(out.postSyncCheckClean.audit.verifiedActiveHistoricalCount, 104);
    assert.match(out.postSyncApplyError, /cannot be combined with --apply/);
    assert.equal(out.postSyncCheckDrift.ok, false);
    assert.equal(out.postSyncCheckDrift.audit.unexpectedChangesDetected, true);
    assert.equal(
      out.postSyncCheckDrift.audit.anomalies.some((a) => a.includes('vyo-essen-01')),
      true
    );
    assert.equal(out.idempotentPlanned, 0);
    assert.equal(out.idempotentSkipped, 112);
    assert.equal(out.idempotentFinalCount, 147);
  } finally {
    cleanupSqliteFiles(dbPath);
  }
});

test('ACID transaction rolls back completely on mid-batch error and surgical rollback restores clean 35-row baseline while protecting referenced items', () => {
  const dbPath = join(tmpdir(), `vyora-stage3-rollback-${process.pid}.sqlite`);
  cleanupSqliteFiles(dbPath);

  try {
    const out = runTsxJson(`
      import { createHash } from 'node:crypto';
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { ORDERED_CATEGORIES } from './src/data/categories.ts';
      import {
        runStage3HistoricalCatalogSync,
        rollbackStage3HistoricalSync
      } from './scripts/sync-historical-catalog-stage3.ts';

      ${seedTempRecoverySqliteFn()}

      (async () => {
        await seedTempRecoverySqlite(${JSON.stringify(dbPath)});
        const db = createSqliteAdapter({ databasePath: ${JSON.stringify(dbPath)} });

        const preRows = await db.all('SELECT * FROM products ORDER BY id ASC');
        const preDigest = createHash('sha256').update(JSON.stringify(preRows)).digest('hex');

        // 1. Mid-batch failure at insert #40 must trigger full ACID ROLLBACK
        let midFailureMsg = '';
        try {
          await runStage3HistoricalCatalogSync({
            apply: true,
            db,
            testHooks: {
              onAfterProductInsert: async (idx) => {
                if (idx === 39) {
                  throw new Error('Simulated crash on insert #40');
                }
              }
            }
          });
        } catch (err) {
          midFailureMsg = err.message;
        }

        const afterFailRows = await db.all('SELECT * FROM products ORDER BY id ASC');
        const afterFailDigest = createHash('sha256').update(JSON.stringify(afterFailRows)).digest('hex');
        const histCountAfterFail = Number(
          (await db.get("SELECT COUNT(*) AS count FROM products WHERE LOWER(id) LIKE 'vyo-hist-%'")).count
        );

        // 2. Clean apply -> test every relational & JSON rollback guard (aborting with 0 deletions) -> then clean surgical rollback
        const applyReport = await runStage3HistoricalCatalogSync({ apply: true, db });
        const insertedId = applyReport.insertedIds[0];

        const tryRollbackExpectAbort = async () => {
          let msg = '';
          try {
            await rollbackStage3HistoricalSync(db, applyReport.insertedIds, applyReport.preservedExistingIds);
          } catch (err) {
            msg = err.message;
          }
          const count = Number((await db.get('SELECT COUNT(*) AS count FROM products')).count);
          return { msg, count };
        };

        // 2a. cart_items reference
        await db.run(
          'INSERT INTO cart_items (user_id, item_id, product_id, quantity) VALUES (?, ?, ?, ?)',
          'user-2', 'cart-item-1', insertedId, 1
        );
        const cartGuard = await tryRollbackExpectAbort();
        await db.run('DELETE FROM cart_items WHERE user_id = ?', 'user-2');

        // 2b. malformed JSON in orders.data_json must fail-closed (never silently ignored)
        await db.run(
          'INSERT INTO orders (id, user_id, status, data_json) VALUES (?, ?, ?, ?)',
          'ORD-MALFORMED', 'user-2', 'processing', '{bad-json'
        );
        const malformedOrderGuard = await tryRollbackExpectAbort();
        await db.run('DELETE FROM orders WHERE id = ?', 'ORD-MALFORMED');

        // 2c. payment_intents.data_json product reference
        await db.run(
          'INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json, status) VALUES (?, ?, ?, ?, ?)',
          'order_rzp_ref', 'user-2', 199900, JSON.stringify({ items: [{ productId: insertedId, quantity: 1 }] }), 'pending'
        );
        const paymentIntentGuard = await tryRollbackExpectAbort();
        await db.run('DELETE FROM payment_intents WHERE razorpay_order_id = ?', 'order_rzp_ref');

        // 2d. malformed JSON in payment_intents.data_json
        await db.run(
          'INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json, status) VALUES (?, ?, ?, ?, ?)',
          'order_rzp_bad', 'user-2', 199900, '{not_valid_json', 'pending'
        );
        const malformedPaymentIntentGuard = await tryRollbackExpectAbort();
        await db.run('DELETE FROM payment_intents WHERE razorpay_order_id = ?', 'order_rzp_bad');

        // 2e. other (non-inserted) product's frequentlyBoughtTogetherIds referencing inserted ID
        const existingRow = await db.get('SELECT data_json FROM products WHERE id = ?', 'vyo-gift-02');
        const parsedExisting = JSON.parse(existingRow.data_json);
        await db.run(
          'UPDATE products SET data_json = ? WHERE id = ?',
          JSON.stringify({ ...parsedExisting, frequentlyBoughtTogetherIds: [insertedId] }),
          'vyo-gift-02'
        );
        const fbtGuard = await tryRollbackExpectAbort();
        await db.run('UPDATE products SET data_json = ? WHERE id = ?', existingRow.data_json, 'vyo-gift-02');

        // 2f. product_reviews reference
        await db.run(
          'INSERT INTO product_reviews (id, product_id, user_name, rating, comment, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          'rev-guard-1', insertedId, 'Reviewer', 5, 'Great', '2026-12-16T00:00:00Z', '2026-12-16T00:00:00Z'
        );
        const reviewGuard = await tryRollbackExpectAbort();
        await db.run('DELETE FROM product_reviews WHERE id = ?', 'rev-guard-1');

        // 2g. Clean surgical rollback succeeds once no references remain
        const rollbackResult = await rollbackStage3HistoricalSync(
          db,
          applyReport.insertedIds,
          applyReport.preservedExistingIds
        );

        const afterRollbackRows = await db.all('SELECT * FROM products ORDER BY id ASC');
        const afterRollbackDigest = createHash('sha256').update(JSON.stringify(afterRollbackRows)).digest('hex');

        await db.close();
        console.log(JSON.stringify({
          midFailureMsg,
          preEqualsAfterFail: preDigest === afterFailDigest,
          countAfterFail: afterFailRows.length,
          histCountAfterFail,
          cartGuard,
          malformedOrderGuard,
          paymentIntentGuard,
          malformedPaymentIntentGuard,
          fbtGuard,
          reviewGuard,
          rollbackResult,
          preEqualsAfterSurgicalRollback: preDigest === afterRollbackDigest
        }));
      })().catch((err) => { console.error(err); process.exit(1); });
    `);

    assert.match(out.midFailureMsg, /Simulated crash on insert #40/);
    assert.equal(out.preEqualsAfterFail, true);
    assert.equal(out.countAfterFail, 35);
    assert.equal(out.histCountAfterFail, 0);
    assert.match(out.cartGuard.msg, /Surgical rollback aborted: cart_items has 1 reference/);
    assert.equal(out.cartGuard.count, 147);
    assert.match(out.malformedOrderGuard.msg, /Surgical rollback aborted: malformed JSON in orders\(ORD-MALFORMED\)\.data_json/);
    assert.equal(out.malformedOrderGuard.count, 147);
    assert.match(out.paymentIntentGuard.msg, /Surgical rollback aborted: payment_intents\(order_rzp_ref\)\.data_json references inserted product/);
    assert.equal(out.paymentIntentGuard.count, 147);
    assert.match(out.malformedPaymentIntentGuard.msg, /Surgical rollback aborted: malformed JSON in payment_intents\(order_rzp_bad\)\.data_json/);
    assert.equal(out.malformedPaymentIntentGuard.count, 147);
    assert.match(out.fbtGuard.msg, /Surgical rollback aborted: product "vyo-gift-02" references inserted product/);
    assert.equal(out.fbtGuard.count, 147);
    assert.match(out.reviewGuard.msg, /Surgical rollback aborted: product_reviews has 1 reference/);
    assert.equal(out.reviewGuard.count, 147);
    assert.equal(out.rollbackResult.deletedCount, 112);
    assert.equal(out.rollbackResult.remainingProductCount, 35);
    assert.equal(out.rollbackResult.checkedTables.includes('payment_intents.data_json'), true);
    assert.equal(out.rollbackResult.checkedTables.includes('products.data_json'), true);
    assert.equal(out.preEqualsAfterSurgicalRollback, true);
  } finally {
    cleanupSqliteFiles(dbPath);
  }
});

test('FBT remapping resolves all 15 historical references to intended vyo-hist-* IDs with zero dangling/unintended targets and preserves existing Neon FBT references', () => {
  const out = runTsxJson(`
    import { ORDERED_CATEGORIES } from './src/data/categories.ts';
    import { runStage3HistoricalCatalogSync } from './scripts/sync-historical-catalog-stage3.ts';

    const existingRows = ${JSON.stringify(EXISTING_35_SNAPSHOT_ROWS)};
    const snapshotProducts = existingRows.map((p, idx) => {
      const payload = {
        id: p.id,
        name: p.name,
        category: p.category,
        ...(p.id === 'vyo-fash-01' ? { frequentlyBoughtTogetherIds: ['vyo-jewel-01', 'vyo-ess-02'] } : {})
      };
      return {
        id: p.id,
        category: p.category,
        name: p.name,
        price: 1000 + idx,
        stock: 10,
        sku: p.sku,
        is_active: 1,
        low_stock_threshold: 10,
        updated_at: '2026-12-01T00:00:00.000Z',
        data_json: JSON.stringify(payload)
      };
    });

    (async () => {
      const report = await runStage3HistoricalCatalogSync({
        apply: false,
        snapshot: {
          products: snapshotProducts,
          categories: ORDERED_CATEGORIES.map((c) => c.id),
          usersCount: 11,
          ordersCount: 14
        }
      });
      console.log(JSON.stringify({
        totalReferencesChecked: report.referenceAudit.totalReferencesChecked,
        danglingMissingTargetCount: report.referenceAudit.danglingMissingTargetCount,
        resolvesToDifferentProductCount: report.referenceAudit.resolvesToDifferentProductCount,
        rewrittenCount: report.referenceAudit.rewrittenCount,
        existingItems: report.referenceAudit.items.filter((i) => i.sourceProductOrigin === 'existing'),
        historicalItems: report.referenceAudit.items.filter((i) => i.sourceProductOrigin !== 'existing')
      }));
    })().catch((err) => { console.error(err); process.exit(1); });
  `);

  assert.equal(out.totalReferencesChecked, 17);
  assert.equal(out.danglingMissingTargetCount, 0);
  assert.equal(out.resolvesToDifferentProductCount, 0);
  assert.equal(out.rewrittenCount, 15);
  assert.equal(out.existingItems.length, 2);
  assert.deepEqual(
    out.existingItems.map((i) => [i.referencedId, i.resolutionStatus, i.resolvedTargetId]),
    [
      ['vyo-jewel-01', 'resolves_to_same_existing_product', 'vyo-jewel-01'],
      ['vyo-ess-02', 'resolves_to_same_existing_product', 'vyo-ess-02']
    ]
  );
  assert.equal(out.historicalItems.length, 15);
  assert.equal(
    out.historicalItems.every(
      (i) =>
        i.resolutionStatus === 'resolves_to_direct_historical_product' &&
        i.referencedId.startsWith('vyo-hist-') &&
        i.resolvedTargetId === i.referencedId
    ),
    true
  );
});

test('Stage 3 preflight enforces strict CLI flags, blocks credentials in argv, blocks direct+pooler prod hosts, redacts query params, and verifies Neon branch identity via API', () => {
  // 1. CLI rejects unknown flags, space-separated value flags, positional args, and secret flags in argv
  const unknownFlagRes = runCliArgs(['--dry-run', '--bogus-flag']);
  assert.notEqual(unknownFlagRes.status, 0);
  assert.match(unknownFlagRes.stderr, /Unknown CLI flag: "--bogus-flag"/);

  const positionalRes = runCliArgs(['--dry-run', 'extra-arg']);
  assert.notEqual(positionalRes.status, 0);
  assert.match(positionalRes.stderr, /Unknown or invalid CLI argument/);

  const missingEqualsRes = runCliArgs(['--dry-run', '--confirm-branch', 'pre-stage3-backup-2026-12-16']);
  assert.notEqual(missingEqualsRes.status, 0);
  assert.match(missingEqualsRes.stderr, /requires "=" syntax/);

  const secretFlagRes = runCliArgs(['--dry-run', '--neon-api-key=napi_SuperSecretKey_123']);
  assert.notEqual(secretFlagRes.status, 0);
  assert.match(secretFlagRes.stderr, /Refusing secret flag "--neon-api-key" on command line/);
  assert.doesNotMatch(secretFlagRes.stderr, /napi_SuperSecretKey_123/);

  const dbUrlFlagRes = runCliArgs(['--dry-run', '--database-url=postgresql://u:MyPass@host/neondb']);
  assert.notEqual(dbUrlFlagRes.status, 0);
  assert.match(dbUrlFlagRes.stderr, /Refusing secret flag "--database-url" on command line/);
  assert.doesNotMatch(dbUrlFlagRes.stderr, /MyPass/);

  // 2. Remote Postgres fails closed when NEON_API_KEY / NEON_PROJECT_ID are missing (before any DB connect)
  const missingNeonProjectRes = runCliArgs(
    [
      '--dry-run',
      '--confirm-branch=pre-stage3-backup-2026-12-16',
      '--expected-endpoint=ep-recovery-123.us-east-2.aws.neon.tech',
      '--expected-db=neondb'
    ],
    {
      DATABASE_URL: 'postgresql://neondb_owner:SecretPass99@ep-recovery-123.us-east-2.aws.neon.tech/neondb?sslmode=require&password=QuerySecret99',
      NEON_PROJECT_ID: '',
      NEON_API_KEY: ''
    }
  );
  assert.notEqual(missingNeonProjectRes.status, 0);
  assert.match(missingNeonProjectRes.stderr, /NEON_PROJECT_ID.*is required/);
  assert.doesNotMatch(missingNeonProjectRes.stderr, /SecretPass99|QuerySecret99/);

  const missingNeonKeyRes = runCliArgs(
    [
      '--dry-run',
      '--confirm-branch=pre-stage3-backup-2026-12-16',
      '--expected-endpoint=ep-recovery-123.us-east-2.aws.neon.tech',
      '--expected-db=neondb',
      '--neon-project-id=proj-123'
    ],
    {
      DATABASE_URL: 'postgresql://neondb_owner:SecretPass99@ep-recovery-123.us-east-2.aws.neon.tech/neondb?sslmode=require',
      NEON_API_KEY: ''
    }
  );
  assert.notEqual(missingNeonKeyRes.status, 0);
  assert.match(missingNeonKeyRes.stderr, /NEON_API_KEY environment variable is required/);
  assert.doesNotMatch(missingNeonKeyRes.stderr, /SecretPass99/);

  // 3. Direct + pooler blocking, hostname normalization, suspected prod segments, query-param redaction, and authoritative Neon API verification
  const report = runTsxJson(`
    import {
      expandNeonHostVariants,
      isSuspectedProductionHost,
      validatePostgresTargetSafety,
      verifyNeonBranchIdentityViaApi,
      redactSecrets
    } from './scripts/sync-historical-catalog-stage3.ts';

    (async () => {
      const variants = expandNeonHostVariants('EP-Alpha-123.US-EAST-2.AWS.NEON.TECH.');
      const poolerVariants = expandNeonHostVariants('ep-alpha-123-pooler.us-east-2.aws.neon.tech');

      const suspectedChecks = {
        prodSeg: isSuspectedProductionHost('ep-prod-123.us-east-2.aws.neon.tech'),
        productionSeg: isSuspectedProductionHost('ep-production-123.us-east-2.aws.neon.tech'),
        mainSeg: isSuspectedProductionHost('ep-main-123.us-east-2.aws.neon.tech'),
        liveSeg: isSuspectedProductionHost('ep-live-123.us-east-2.aws.neon.tech'),
        primarySeg: isSuspectedProductionHost('ep-primary-123.us-east-2.aws.neon.tech'),
        backupAllowed: isSuspectedProductionHost('ep-backup-stage3-123.us-east-2.aws.neon.tech')
      };

      const failures = {};
      const expectFail = async (label, fn) => {
        try {
          await fn();
          failures[label] = 'expected failure';
        } catch (err) {
          failures[label] = err.message;
        }
      };

      // Passing direct prod host must block -pooler target too
      await expectFail('direct_forbids_pooler', () => validatePostgresTargetSafety({
        databaseUrl: 'postgresql://u:sec@ep-alpha-999-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
        confirmBranch: 'pre-stage3-backup-2026-12-16',
        expectedEndpoint: 'ep-alpha-999-pooler.us-east-2.aws.neon.tech.',
        expectedDatabase: 'neondb',
        forbiddenProductionHosts: ['ep-alpha-999.us-east-2.aws.neon.tech']
      }));

      // Passing -pooler prod host must block direct target too
      await expectFail('pooler_forbids_direct', () => validatePostgresTargetSafety({
        databaseUrl: 'postgresql://u:sec@ep-alpha-999.us-east-2.aws.neon.tech/neondb?sslmode=require',
        confirmBranch: 'pre-stage3-backup-2026-12-16',
        expectedEndpoint: 'ep-alpha-999.us-east-2.aws.neon.tech',
        expectedDatabase: 'neondb',
        forbiddenProductionHosts: ['ep-alpha-999-pooler.us-east-2.aws.neon.tech']
      }));

      // Mock Neon API returning main + backup branch & endpoints
      const mockApiFetch = async (url) => {
        const makeResp = (ok, status, statusText, body) => ({
          ok,
          status,
          statusText,
          json: async () => body
        });
        if (String(url).endsWith('/branches')) {
          return makeResp(true, 200, 'OK', {
            branches: [
              { id: 'br-main-1', name: 'main', primary: true, default: true },
              { id: 'br-bak-2', name: 'pre-stage3-backup-2026-12-16', primary: false, default: false }
            ]
          });
        }
        if (String(url).endsWith('/endpoints')) {
          return makeResp(true, 200, 'OK', {
            endpoints: [
              { id: 'ep-main-id', host: 'ep-autumn-pond-111.us-east-2.aws.neon.tech', branch_id: 'br-main-1' },
              { id: 'ep-bak-id', host: 'ep-spring-meadow-222.us-east-2.aws.neon.tech', branch_id: 'br-bak-2' }
            ]
          });
        }
        return makeResp(false, 404, 'Not Found', {});
      };

      const verifiedDirect = await verifyNeonBranchIdentityViaApi({
        projectId: 'proj-abc',
        apiKey: 'napi_SecretToken_XYZ',
        expectedBranch: 'pre-stage3-backup-2026-12-16',
        targetHost: 'EP-Spring-Meadow-222.us-east-2.aws.neon.tech.',
        fetchFn: mockApiFetch
      });

      const verifiedPooler = await verifyNeonBranchIdentityViaApi({
        projectId: 'proj-abc',
        apiKey: 'napi_SecretToken_XYZ',
        expectedBranch: 'pre-stage3-backup-2026-12-16',
        targetHost: 'ep-spring-meadow-222-pooler.us-east-2.aws.neon.tech',
        fetchFn: mockApiFetch
      });

      await expectFail('api_blocks_main_direct', () => verifyNeonBranchIdentityViaApi({
        projectId: 'proj-abc',
        apiKey: 'napi_SecretToken_XYZ',
        expectedBranch: 'pre-stage3-backup-2026-12-16',
        targetHost: 'ep-autumn-pond-111.us-east-2.aws.neon.tech',
        fetchFn: mockApiFetch
      }));

      await expectFail('api_blocks_main_pooler', () => verifyNeonBranchIdentityViaApi({
        projectId: 'proj-abc',
        apiKey: 'napi_SecretToken_XYZ',
        expectedBranch: 'pre-stage3-backup-2026-12-16',
        targetHost: 'ep-autumn-pond-111-pooler.us-east-2.aws.neon.tech',
        fetchFn: mockApiFetch
      }));

      await expectFail('api_unavailable_fails_closed', () => verifyNeonBranchIdentityViaApi({
        projectId: 'proj-abc',
        apiKey: 'napi_SecretToken_XYZ',
        expectedBranch: 'pre-stage3-backup-2026-12-16',
        targetHost: 'ep-spring-meadow-222.us-east-2.aws.neon.tech',
        fetchFn: async () => ({ ok: false, status: 503, statusText: 'Service Unavailable', json: async () => ({}) })
      }));

      const redactedQuery = redactSecrets(
        'err postgresql://neondb_owner:p@ss@ep-h.neon.tech/neondb?sslmode=require&password=pw_123&sslpassword=ssl_456&token=tok_789 Bearer napi_SecretToken_XYZ'
      );

      console.log(JSON.stringify({
        variants,
        poolerVariants,
        suspectedChecks,
        failures,
        verifiedDirect,
        verifiedPooler,
        redactedQuery
      }));
    })().catch((err) => { console.error(err); process.exit(1); });
  `);

  assert.deepEqual(report.variants.sort(), [
    'ep-alpha-123-pooler.us-east-2.aws.neon.tech',
    'ep-alpha-123.us-east-2.aws.neon.tech'
  ]);
  assert.deepEqual(report.poolerVariants.sort(), [
    'ep-alpha-123-pooler.us-east-2.aws.neon.tech',
    'ep-alpha-123.us-east-2.aws.neon.tech'
  ]);
  assert.deepEqual(report.suspectedChecks, {
    prodSeg: true,
    productionSeg: true,
    mainSeg: true,
    liveSeg: true,
    primarySeg: true,
    backupAllowed: false
  });
  assert.match(report.failures.direct_forbids_pooler, /direct and pooler variants blocked/);
  assert.match(report.failures.pooler_forbids_direct, /direct and pooler variants blocked/);
  assert.equal(report.verifiedDirect.branchIdentityIndependentlyVerified, true);
  assert.equal(report.verifiedDirect.branchId, 'br-bak-2');
  assert.equal(report.verifiedDirect.endpointId, 'ep-bak-id');
  assert.equal(report.verifiedPooler.branchIdentityIndependentlyVerified, true);
  assert.match(report.failures.api_blocks_main_direct, /primary\/default\/production Neon branch/);
  assert.match(report.failures.api_blocks_main_pooler, /primary\/default\/production Neon branch/);
  assert.match(report.failures.api_unavailable_fails_closed, /HTTP 503 Service Unavailable/);
  assert.doesNotMatch(report.redactedQuery, /p@ss|pw_123|ssl_456|tok_789|napi_SecretToken_XYZ/);
  assert.match(report.redactedQuery, /postgresql:\/\/\*\*\*@ep-h\.neon\.tech/);
  assert.match(report.redactedQuery, /password=\*\*\*/);
  assert.match(report.redactedQuery, /sslpassword=\*\*\*/);
  assert.match(report.redactedQuery, /Bearer \*\*\*/);
});

test('Stage 3 NEON_API_BASE_URL lock-down: rejects overrides in real runs, sends zero requests to fake endpoint, and allows mock fetchFn in tests', async () => {
  const receivedRequests = [];
  const fakeServer = createServer((req, res) => {
    receivedRequests.push({
      method: req.method,
      url: req.url,
      authorization: req.headers.authorization || ''
    });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ branches: [], endpoints: [] }));
  });

  await new Promise((resolveListen, rejectListen) => {
    fakeServer.once('error', rejectListen);
    fakeServer.listen(0, '127.0.0.1', () => resolveListen());
  });

  const address = fakeServer.address();
  assert.ok(address && typeof address === 'object');
  const fakeBaseUrl = `http://127.0.0.1:${address.port}/api/v2`;

  const runCliAsync = (envOverrides) =>
    new Promise((resolveRun, rejectRun) => {
      const child = spawn(
        process.execPath,
        [
          tsxCli,
          join(projectRoot, 'scripts', 'sync-historical-catalog-stage3.ts'),
          '--dry-run',
          '--confirm-branch=pre-stage3-backup-2026-12-16',
          '--expected-endpoint=ep-spring-meadow-222.us-east-2.aws.neon.tech',
          '--expected-db=neondb',
          '--neon-project-id=proj-abc'
        ],
        {
          cwd: projectRoot,
          env: {
            ...process.env,
            DATABASE_URL:
              'postgresql://neondb_owner:SuperSecretPgPass123@ep-spring-meadow-222.us-east-2.aws.neon.tech/neondb?sslmode=require',
            NEON_API_KEY: 'napi_FakeLeakProbeSecret_999',
            ...envOverrides
          },
          encoding: 'utf8'
        }
      );

      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => {
        stdout += String(chunk);
      });
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk);
      });
      child.on('error', rejectRun);
      child.on('close', (code) => {
        resolveRun({ status: code, stdout, stderr });
      });
    });

  try {
    // 1. Real CLI run with NEON_API_BASE_URL pointing to a fake HTTP server fails closed before network I/O
    const fakeEnvRun = await runCliAsync({ NEON_API_BASE_URL: fakeBaseUrl });
    assert.notEqual(fakeEnvRun.status, 0);
    assert.match(fakeEnvRun.stderr, /Refusing NEON_API_BASE_URL override in real CLI runs/);
    assert.match(fakeEnvRun.stderr, /https:\/\/console\.neon\.tech\/api\/v2/);
    assert.doesNotMatch(fakeEnvRun.stdout + fakeEnvRun.stderr, /SuperSecretPgPass123|napi_FakeLeakProbeSecret_999/);
    assert.equal(receivedRequests.length, 0);

    // 2. Real CLI run rejects ANY NEON_API_BASE_URL override, even if set to the official URL
    const officialEnvOverrideRun = await runCliAsync({
      NEON_API_BASE_URL: 'https://console.neon.tech/api/v2'
    });
    assert.notEqual(officialEnvOverrideRun.status, 0);
    assert.match(officialEnvOverrideRun.stderr, /Refusing NEON_API_BASE_URL override in real CLI runs/);
    assert.doesNotMatch(
      officialEnvOverrideRun.stdout + officialEnvOverrideRun.stderr,
      /SuperSecretPgPass123|napi_FakeLeakProbeSecret_999/
    );
    assert.equal(receivedRequests.length, 0);

    // 3. Direct verifyNeonBranchIdentityViaApi without injected mock fetchFn rejects non-official URL before sending API key
    const directCheckChild = await new Promise((resolveRun, rejectRun) => {
      const child = spawn(
        process.execPath,
        [
          tsxCli,
          '--eval',
          `
            import { verifyNeonBranchIdentityViaApi, OFFICIAL_NEON_API_BASE_URL } from './scripts/sync-historical-catalog-stage3.ts';
            (async () => {
              let realRunRejected = '';
              try {
                await verifyNeonBranchIdentityViaApi({
                  projectId: 'proj-abc',
                  apiKey: 'napi_FakeLeakProbeSecret_999',
                  expectedBranch: 'pre-stage3-backup-2026-12-16',
                  targetHost: 'ep-spring-meadow-222.us-east-2.aws.neon.tech',
                  apiBaseUrl: ${JSON.stringify(fakeBaseUrl)}
                });
              } catch (err) {
                realRunRejected = err instanceof Error ? err.message : String(err);
              }

              const fetchedUrls = [];
              const mockVerified = await verifyNeonBranchIdentityViaApi({
                projectId: 'proj-abc',
                apiKey: 'napi_TestMockOnly_111',
                expectedBranch: 'pre-stage3-backup-2026-12-16',
                targetHost: 'ep-spring-meadow-222.us-east-2.aws.neon.tech',
                apiBaseUrl: 'https://mock.neon.test/api/v2',
                fetchFn: async (url) => {
                  fetchedUrls.push(String(url));
                  if (String(url).endsWith('/branches')) {
                    return {
                      ok: true,
                      status: 200,
                      statusText: 'OK',
                      json: async () => ({
                        branches: [{ id: 'br-bak-2', name: 'pre-stage3-backup-2026-12-16', primary: false, default: false }]
                      })
                    };
                  }
                  return {
                    ok: true,
                    status: 200,
                    statusText: 'OK',
                    json: async () => ({
                      endpoints: [{ id: 'ep-bak-id', host: 'ep-spring-meadow-222.us-east-2.aws.neon.tech', branch_id: 'br-bak-2' }]
                    })
                  };
                }
              });

              console.log(JSON.stringify({
                officialUrl: OFFICIAL_NEON_API_BASE_URL,
                realRunRejected,
                fetchedUrls,
                mockVerified
              }));
            })().catch((err) => { console.error(err); process.exit(1); });
          `
        ],
        { cwd: projectRoot, encoding: 'utf8' }
      );
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => {
        stdout += String(chunk);
      });
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk);
      });
      child.on('error', rejectRun);
      child.on('close', (code) => {
        resolveRun({ status: code, stdout, stderr });
      });
    });

    assert.equal(directCheckChild.status, 0, directCheckChild.stderr);
    const parsed = JSON.parse(directCheckChild.stdout.trim().split('\n').pop());
    assert.equal(parsed.officialUrl, 'https://console.neon.tech/api/v2');
    assert.match(parsed.realRunRejected, /Refusing non-official Neon API base URL/);
    assert.match(parsed.realRunRejected, /https:\/\/console\.neon\.tech\/api\/v2/);
    assert.equal(receivedRequests.length, 0);
    assert.deepEqual(parsed.fetchedUrls, [
      'https://mock.neon.test/api/v2/projects/proj-abc/branches',
      'https://mock.neon.test/api/v2/projects/proj-abc/endpoints'
    ]);
    assert.equal(parsed.mockVerified.branchIdentityIndependentlyVerified, true);
  } finally {
    await new Promise((resolveClose) => fakeServer.close(() => resolveClose()));
  }
});
