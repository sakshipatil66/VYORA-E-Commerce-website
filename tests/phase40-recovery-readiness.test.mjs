import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';

const projectRoot = resolve(import.meta.dirname, '..');
const phase40Dir = join(projectRoot, 'docs', 'phase40');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const runTsxJson = (code) => {
  const res = spawnSync(process.execPath, [tsxCli, '-e', code], {
    cwd: projectRoot,
    encoding: 'utf8'
  });
  if (res.status !== 0) {
    throw new Error(`tsx exited ${res.status}:\n${res.stderr || res.stdout}`);
  }
  const lines = res.stdout.trim().split('\n').filter(Boolean);
  return JSON.parse(lines[lines.length - 1]);
};

const cleanupSqlite = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const f = `${dbPath}${suffix}`;
    if (existsSync(f)) rmSync(f, { force: true });
  }
};

test('Phase 40 artifacts exist, are deterministic, and preserve 112/112 INITIAL_PRODUCTS with 0 expansion leakage', () => {
  const precheckPath = join(phase40Dir, 'phase40-precheck-readonly.sql');
  const recoveryPath = join(phase40Dir, 'phase40-production-recovery.sql');
  const rollbackPath = join(phase40Dir, 'phase40-rollback.sql');
  const manifestPath = join(phase40Dir, 'phase40-recovery-manifest.json');

  for (const p of [precheckPath, recoveryPath, rollbackPath, manifestPath]) {
    assert.equal(existsSync(p), true, `Missing artifact: ${p}`);
  }

  const firstHash = createHash('sha256').update(readFileSync(recoveryPath, 'utf8')).digest('hex');
  const firstManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  // Re-run into a temp dir and confirm byte-for-byte determinism
  const tmpOut = join(tmpdir(), `vyora-phase40-det-${Date.now()}`);
  mkdirSync(tmpOut, { recursive: true });
  try {
    const run = spawnSync(
      process.execPath,
      [tsxCli, 'scripts/generate-phase40-recovery-sql.ts', '--archive-profile=zero-duplicate', `--out-dir=${tmpOut}`],
      { cwd: projectRoot, encoding: 'utf8' }
    );
    assert.equal(run.status, 0, run.stderr || run.stdout);
    const secondHash = createHash('sha256').update(readFileSync(join(tmpOut, 'phase40-production-recovery.sql'), 'utf8')).digest('hex');
    const secondManifest = JSON.parse(readFileSync(join(tmpOut, 'phase40-recovery-manifest.json'), 'utf8'));
    assert.equal(secondHash, firstHash, 'Recovery SQL must be deterministic across runs');
    assert.equal(secondManifest.manifestSha256, firstManifest.manifestSha256);
  } finally {
    rmSync(tmpOut, { recursive: true, force: true });
  }

  assert.equal(firstManifest.counts.preservedExistingLiveRows, 35);
  assert.equal(firstManifest.counts.initialProductsPreserved, 112);
  assert.equal(firstManifest.counts.directInserts, 79);
  assert.equal(firstManifest.counts.remappedCollisionInserts, 33);
  assert.equal(firstManifest.counts.totalPlannedInserts, 112);
  assert.equal(firstManifest.counts.archivedNewOverlaps, 32);
  assert.equal(firstManifest.counts.activeNewInserts, 80);
  assert.equal(firstManifest.counts.expectedFinalTotalRows, 147);
  assert.equal(firstManifest.counts.expectedFinalActiveStorefrontRows, 115);
  assert.equal(firstManifest.counts.excludedExpansionProducts, 6);

  // Confirm all 15 FBT references across 8 products resolve with 0 dangling & 0 mismatched
  assert.equal(firstManifest.frequentlyBoughtTogetherAudit.totalReferencesChecked, 15);
  assert.equal(firstManifest.frequentlyBoughtTogetherAudit.rewrittenCount, 15);
  assert.equal(firstManifest.frequentlyBoughtTogetherAudit.danglingMissingTargetCount, 0);
  assert.equal(firstManifest.frequentlyBoughtTogetherAudit.resolvesToDifferentProductCount, 0);

  // Confirm zero expansion IDs in direct/remapped insert lists
  const expIds = new Set(firstManifest.excludedExpansionProducts.map((p) => p.id));
  const allPlannedIds = [
    ...firstManifest.preparedRecordsSummary.directIds,
    ...firstManifest.preparedRecordsSummary.remappedIds
  ];
  assert.equal(allPlannedIds.length, 112);
  assert.equal(new Set(allPlannedIds).size, 112);
  for (const id of allPlannedIds) {
    assert.equal(expIds.has(id), false, `Expansion product ${id} leaked into recovery manifest`);
  }
});

test('Phase 40 SQL files pass strict static safety, schema, cascade, and secret checks', () => {
  const precheckSql = readFileSync(join(phase40Dir, 'phase40-precheck-readonly.sql'), 'utf8');
  const recoverySql = readFileSync(join(phase40Dir, 'phase40-production-recovery.sql'), 'utf8');
  const rollbackSql = readFileSync(join(phase40Dir, 'phase40-rollback.sql'), 'utf8');

  // Precheck must be strictly read-only (strip SQL comments first)
  const precheckNoComments = precheckSql.replace(/--.*$/gm, '');
  for (const forbidden of ['INSERT ', 'UPDATE ', 'DELETE ', 'TRUNCATE ', 'DROP ', 'ALTER ', 'CREATE ']) {
    assert.equal(
      precheckNoComments.toUpperCase().includes(forbidden),
      false,
      `Precheck SQL must not contain ${forbidden}`
    );
  }

  // Recovery SQL must contain ZERO mutating UPDATE/DELETE/TRUNCATE/DROP statements
  const recoveryNoComments = recoverySql
    .replace(/--.*$/gm, '')
    .replace(/\$vyo_json(?:_\d+)?\$[\s\S]*?\$vyo_json(?:_\d+)?\$/g, '$JSON$');
  assert.equal(/\bDELETE\s+FROM\b/i.test(recoveryNoComments), false, 'Recovery SQL must never DELETE rows');
  assert.equal(/\bUPDATE\s+public\./i.test(recoveryNoComments), false, 'Recovery SQL must never UPDATE existing rows');
  assert.equal(/\bTRUNCATE\b/i.test(recoveryNoComments), false, 'Recovery SQL must never TRUNCATE');
  assert.equal(/\bDROP\s+TABLE\b/i.test(recoveryNoComments), false, 'Recovery SQL must never DROP TABLE');

  // Recovery SQL must wrap everything in BEGIN; ... COMMIT;, lock products, check pg_input_is_valid, and guard products_sku_unique
  assert.match(recoverySql, /^BEGIN;/m);
  assert.match(recoverySql, /^COMMIT;$/m);
  assert.match(recoverySql, /LOCK TABLE public\.products IN SHARE ROW EXCLUSIVE MODE/);
  assert.match(recoverySql, /pg_input_is_valid\(data_json, 'jsonb'\)/);
  assert.match(recoverySql, /products_sku_unique/);
  assert.match(recoverySql, /IDEMPOTENT RERUN/);
  assert.match(recoverySql, /v_pre_wishlist_count/);
  assert.match(recoverySql, /v_post_wishlist_count/);
  assert.match(recoverySql, /v_active_products/);
  assert.match(recoverySql, /v_archived_products/);
  assert.match(recoverySql, /PHASE 40 RECOVERY VERIFIED: total=%, active=%, archived=%/);

  // Rollback SQL must check ALL relational + JSON dependency tables before DELETE
  for (const tableRef of [
    'public.cart_items',
    'public.wishlists',
    'public.product_reviews',
    'public.inventory_logs',
    'public.return_items',
    'public.orders',
    'public.payment_intents',
    'public.home_banners',
    'public.cms_settings',
    'frequentlyBoughtTogetherIds'
  ]) {
    assert.equal(rollbackSql.includes(tableRef), true, `Rollback SQL missing guard for ${tableRef}`);
  }
  assert.match(rollbackSql, /AND id NOT IN \(/);
  // All 6 JSON array traversals inside the rollback transaction block must guard with jsonb_typeof(...) = 'array'
  const rollbackTxBlock = rollbackSql.split('COMMIT;')[0];
  assert.equal(
    (rollbackTxBlock.match(/jsonb_typeof\([^)]+\)\s*=\s*'array'/g) || []).length,
    6,
    'Rollback SQL must guard all 6 JSON array traversals with jsonb_typeof(...) = \'array\''
  );
  assert.equal(
    /jsonb_array_elements(?:_text)?\(COALESCE\(/i.test(rollbackTxBlock),
    false,
    'Rollback SQL must not use unguarded COALESCE inside jsonb_array_elements*'
  );

  // Secret hygiene check across all generated SQL & manifest files
  for (const content of [precheckSql, recoverySql, rollbackSql]) {
    assert.equal(/rzp_live_[A-Za-z0-9]+/.test(content), false);
    assert.equal(/xkeysib-[A-Za-z0-9-]+/.test(content), false);
    assert.equal(/postgres(?:ql)?:\/\/[^/\s]+:[^@\s]+@/.test(content), false);
  }
});

test('Phase 40 SQLite full zero-loss rehearsal preserves 35 live rows, wishlists, carts, orders, reviews, inventory, SKUs, and idempotency', () => {
  const dbPath = join(tmpdir(), `vyora-phase40-rehearsal-${Date.now()}.sqlite`);
  try {
    const out = runTsxJson(`
      import { createHash } from 'node:crypto';
      import { readFileSync } from 'node:fs';
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { ORDERED_CATEGORIES } from './src/data/categories.ts';
      import { INITIAL_PRODUCTS } from './src/data/products.ts';
      import { VERIFIED_EXPANSION_PRODUCTS } from './src/data/verifiedExpansionProducts.ts';
      import { buildPhase40RecoveryArtifacts } from './scripts/generate-phase40-recovery-sql.ts';

      (async () => {
      const { manifest, preparedRecords, existingRows } = buildPhase40RecoveryArtifacts();
      const db = createSqliteAdapter({ databasePath: ${JSON.stringify(dbPath)} });
      await ensureSqliteSchema(db);

      for (const cat of ORDERED_CATEGORIES) {
        await db.run('INSERT INTO categories (id, label, description, image) VALUES (?, ?, ?, ?)', cat.id, cat.label, cat.description, cat.bannerImage);
      }

      // Seed exact 35 baseline live rows
      for (const row of existingRows) {
        await db.run(
          'INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          row.id, row.category, row.name, row.price, row.stock, row.sku, row.is_active, row.low_stock_threshold, row.updated_at, row.data_json
        );
      }

      // Seed users, orders, carts, wishlists (ON DELETE CASCADE), reviews, inventory logs, returns
      await db.run("INSERT INTO users (id, name, email, phone, password_hash, role) VALUES ('u1', 'Customer 1', 'c1@vyora.test', '9100000001', 'h', 'customer')");
      await db.run("INSERT INTO cart_items (user_id, item_id, product_id, quantity) VALUES ('u1', 'ci1', 'vyo-fash-01', 1)");
      await db.run("INSERT INTO wishlists (user_id, product_id) VALUES ('u1', 'vyo-fash-02')");
      await db.run("INSERT INTO orders (id, user_id, status, data_json) VALUES ('ORD-1', 'u1', 'paid', ?)", JSON.stringify({ id: 'ORD-1', items: [{ productId: 'vyo-ess-01', quantity: 1 }] }));
      await db.run("INSERT INTO product_reviews (id, product_id, user_id, user_name, rating, comment, status, created_at, updated_at) VALUES ('r1', 'vyo-jewel-01', 'u1', 'C1', 5, 'Great', 'approved', '2026-12-01', '2026-12-01')");
      await db.run("INSERT INTO inventory_logs (id, product_id, sku, product_name, previous_quantity, adjusted_quantity, new_quantity, reason) VALUES ('il1', 'vyo-fit-01', 'VY-FIT-01', 'Mat', 1, -1, 0, 'sale')");
      await db.run("INSERT INTO return_requests (id, order_id, user_id, status, reason) VALUES ('rr1', 'ORD-1', 'u1', 'requested', 'size')");
      await db.run("INSERT INTO return_items (id, return_id, order_id, product_id, product_name, sku, ordered_quantity, requested_quantity) VALUES ('ri1', 'rr1', 'ORD-1', 'vyo-ess-01', 'Ghee', 'VY-ESS-01', 1, 1)");

      const hashRows = async () => {
        const rows = await db.all('SELECT id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id IN (' + existingRows.map(() => '?').join(',') + ') ORDER BY id ASC', ...existingRows.map(r => r.id));
        return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
      };

      const preHash = await hashRows();

      const applyAdditive = async () => {
        let inserted = 0;
        await db.transaction(async (tx) => {
          for (const rec of preparedRecords) {
            const s = rec.sqlRow;
            const res = await tx.run(
              'INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
              s.id, s.category, s.name, s.price, s.stock, s.sku, s.is_active, s.low_stock_threshold, s.updated_at, s.data_json
            );
            inserted += Number(res.changes ?? 0);
          }
        });
        return inserted;
      };

      const firstInserted = await applyAdditive();
      const postHash1 = await hashRows();
      const secondInserted = await applyAdditive();
      const postHash2 = await hashRows();

      const totalRows = Number((await db.get('SELECT COUNT(*) AS c FROM products')).c);
      const activeRows = Number((await db.get('SELECT COUNT(*) AS c FROM products WHERE COALESCE(is_active, 1) = 1')).c);
      const archivedRows = Number((await db.get('SELECT COUNT(*) AS c FROM products WHERE COALESCE(is_active, 1) = 0')).c);
      const dupSkus = Number((await db.get("SELECT COUNT(*) AS c FROM (SELECT LOWER(sku) AS s FROM products WHERE sku IS NOT NULL AND sku <> '' GROUP BY LOWER(sku) HAVING COUNT(*) > 1)")).c);
      const expPresent = Number((await db.get('SELECT COUNT(*) AS c FROM products WHERE id IN (' + VERIFIED_EXPANSION_PRODUCTS.map(() => '?').join(',') + ')', ...VERIFIED_EXPANSION_PRODUCTS.map(p => p.id))).c);

      const deps = {
        carts: Number((await db.get('SELECT COUNT(*) AS c FROM cart_items')).c),
        wishlists: Number((await db.get('SELECT COUNT(*) AS c FROM wishlists')).c),
        orders: Number((await db.get('SELECT COUNT(*) AS c FROM orders')).c),
        reviews: Number((await db.get('SELECT COUNT(*) AS c FROM product_reviews')).c),
        invLogs: Number((await db.get('SELECT COUNT(*) AS c FROM inventory_logs')).c),
        returnItems: Number((await db.get('SELECT COUNT(*) AS c FROM return_items')).c)
      };

      const allAfter = await db.all('SELECT id, sku, is_active, data_json FROM products');
      const allIds = new Set(allAfter.map(r => r.id));
      let parityErrors = 0;
      let unresolvedFbt = 0;
      for (const r of allAfter) {
        const parsed = JSON.parse(r.data_json);
        if (parsed.id !== r.id) parityErrors++;
        if (r.is_active !== null && Object.prototype.hasOwnProperty.call(parsed, 'isActive') && Boolean(parsed.isActive) !== (r.is_active !== 0)) parityErrors++;
        if (Array.isArray(parsed.frequentlyBoughtTogetherIds)) {
          for (const targetId of parsed.frequentlyBoughtTogetherIds) {
            if (!allIds.has(targetId)) unresolvedFbt++;
          }
        }
      }

      await db.close();
      console.log(JSON.stringify({
        firstInserted,
        secondInserted,
        hashesMatch: preHash === postHash1 && postHash1 === postHash2,
        totalRows,
        activeRows,
        archivedRows,
        dupSkus,
        expPresent,
        deps,
        parityErrors,
        unresolvedFbt,
        manifestTotal: manifest.counts.expectedFinalTotalRows
      }));
      })().catch((err) => { console.error(err); process.exit(1); });
    `);

    assert.equal(out.firstInserted, 112);
    assert.equal(out.secondInserted, 0, 'Second run must be an idempotent no-op');
    assert.equal(out.hashesMatch, true, 'All 35 live rows must remain byte-for-byte unchanged');
    assert.equal(out.totalRows, 147);
    assert.equal(out.activeRows, 115);
    assert.equal(out.archivedRows, 32);
    assert.equal(out.dupSkus, 0);
    assert.equal(out.expPresent, 0);
    assert.equal(out.parityErrors, 0);
    assert.equal(out.unresolvedFbt, 0);
    assert.deepEqual(out.deps, {
      carts: 1,
      wishlists: 1,
      orders: 1,
      reviews: 1,
      invLogs: 1,
      returnItems: 1
    });
  } finally {
    cleanupSqlite(dbPath);
  }
});

test('Existing integrations (WhatsApp 917507559161, Razorpay TEST mode, Demo guard, Brevo) and image catalogue integrity remain intact', () => {
  const renderYaml = readFileSync(join(projectRoot, 'render.yaml'), 'utf8');
  assert.match(renderYaml, /VITE_WHATSAPP_BUSINESS_NUMBER[\s\S]*?"917507559161"/);
  assert.match(renderYaml, /RAZORPAY_MODE[\s\S]*?value:\s*test/);
  assert.match(renderYaml, /VYORA_DEMO_MODE[\s\S]*?value:\s*"1"/);
  assert.match(renderYaml, /VYORA_AUTO_SEED_DEMO[\s\S]*?value:\s*"0"/);
  assert.match(renderYaml, /BREVO_API_KEY/);
  assert.match(renderYaml, /BREVO_FROM/);

  const imgCheck = runTsxJson(`
    import { INITIAL_PRODUCTS } from './src/data/products.ts';
    import { VERIFIED_EXPANSION_PRODUCTS } from './src/data/verifiedExpansionProducts.ts';
    const primaryImgs = new Set();
    let dupPrimary = 0;
    let invalidUrl = 0;
    let missingGallery = 0;
    let badPrice = 0;
    for (const p of INITIAL_PRODUCTS) {
      if (primaryImgs.has(p.primaryImage)) dupPrimary++;
      primaryImgs.add(p.primaryImage);
      if (!Array.isArray(p.images) || p.images.length === 0) missingGallery++;
      for (const u of [p.primaryImage, ...p.images]) {
        if (typeof u !== 'string' || !/^https:\\/\\//.test(u)) invalidUrl++;
      }
      if (!(p.discountPrice > 0) || !(p.originalPrice >= p.discountPrice)) badPrice++;
    }
    const initIds = new Set(INITIAL_PRODUCTS.map(p => p.id));
    const expOverlap = VERIFIED_EXPANSION_PRODUCTS.filter(p => initIds.has(p.id)).length;
    console.log(JSON.stringify({
      initialCount: INITIAL_PRODUCTS.length,
      expansionCount: VERIFIED_EXPANSION_PRODUCTS.length,
      expOverlap,
      dupPrimary,
      invalidUrl,
      missingGallery,
      badPrice
    }));
  `);
  assert.deepEqual(imgCheck, {
    initialCount: 112,
    expansionCount: 6,
    expOverlap: 0,
    dupPrimary: 0,
    invalidUrl: 0,
    missingGallery: 0,
    badPrice: 0
  });
});
