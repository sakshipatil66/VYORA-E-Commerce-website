import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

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

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const EXISTING_35_IDS = [
  'vyo-fash-01', 'vyo-fash-02', 'vyo-fash-03', 'vyo-fash-07',
  'vyo-men-01', 'vyo-men-02', 'vyo-men-03',
  'vyo-jewel-01', 'vyo-jewel-02', 'vyo-jewel-03',
  'vyo-beauty-01', 'vyo-beauty-02', 'vyo-beauty-03',
  'vyo-elec-01', 'vyo-elec-02', 'vyo-elec-03',
  'vyo-home-01', 'vyo-home-02', 'vyo-home-03',
  'vyo-foot-01', 'vyo-foot-02', 'vyo-foot-03',
  'vyo-bags-01', 'vyo-bags-02', 'vyo-bags-03',
  'vyo-toys-01', 'vyo-toys-02',
  'vyo-stat-01', 'vyo-stat-02',
  'vyo-fit-01', 'vyo-fit-02',
  'vyo-ess-01', 'vyo-ess-02',
  'vyo-gift-01', 'vyo-gift-02'
];

test('restored 112-product catalog & 12 historical categories are intact and Node-compatible', () => {
  const data = runTsxJson(`
    import { INITIAL_PRODUCTS } from './src/data/products.ts';
    import { ORDERED_CATEGORIES, CATEGORY_METADATA, isWomensProduct, isMensProduct } from './src/data/categories.ts';
    const byCategory = Object.fromEntries(ORDERED_CATEGORIES.map((c) => [c.id, 0]));
    for (const p of INITIAL_PRODUCTS) {
      byCategory[p.category] = (byCategory[p.category] || 0) + 1;
    }
    const subCategories = [...new Set(INITIAL_PRODUCTS.map((p) => p.subCategory))];
    const missingImages = INITIAL_PRODUCTS.filter((p) => !p.primaryImage || !Array.isArray(p.images) || p.images.length === 0).map((p) => p.id);
    const kidsItem = INITIAL_PRODUCTS.find((p) => p.id === 'vyo-fash-06');
    const sareeItem = INITIAL_PRODUCTS.find((p) => p.id === 'vyo-fash-07');
    const mensItem = INITIAL_PRODUCTS.find((p) => p.id === 'vyo-men-01');
    const legacy35Womens = { id: 'vyo-fash-01', category: 'fashion', subCategory: 'Banarasi & Silk Sarees', name: 'Saree' };
    const legacy35Mens = { id: 'vyo-men-01', category: 'fashion', subCategory: 'Men Sherwanis', name: 'Sherwani' };
    const legacy35BridalJutti = { id: 'vyo-foot-01', category: 'footwear', subCategory: 'Bridal Juttis', name: 'Jutti' };
    console.log(JSON.stringify({
      totalProducts: INITIAL_PRODUCTS.length,
      categoryCount: ORDERED_CATEGORIES.length,
      byCategory,
      subCategoryCount: subCategories.length,
      missingImages,
      fashionBanner: CATEGORY_METADATA.fashion.bannerImage,
      allCategoriesHaveStrings: ORDERED_CATEGORIES.every((c) => typeof c.bannerImage === 'string' && c.bannerImage.length > 0 && c.label.length > 0),
      kidsGender: { women: isWomensProduct(kidsItem), men: isMensProduct(kidsItem) },
      sareeGender: { women: isWomensProduct(sareeItem), men: isMensProduct(sareeItem) },
      mensGender: { women: isWomensProduct(mensItem), men: isMensProduct(mensItem) },
      legacy35Gender: {
        women: isWomensProduct(legacy35Womens),
        men: isMensProduct(legacy35Mens),
        bridalJuttiWomen: isWomensProduct(legacy35BridalJutti)
      }
    }));
  `);

  assert.equal(data.totalProducts, 112);
  assert.equal(data.categoryCount, 12);
  assert.equal(data.subCategoryCount, 46);
  assert.deepEqual(data.missingImages, []);
  assert.equal(data.allCategoriesHaveStrings, true);
  assert.equal(data.fashionBanner, '/assets/hero/hero_royal_couture_1793694603599.jpg');
  assert.deepEqual(data.byCategory, {
    fashion: 19,
    jewellery: 9,
    beauty: 9,
    electronics: 9,
    home: 9,
    footwear: 9,
    bags: 8,
    toys: 8,
    stationery: 8,
    fitness: 8,
    essentials: 8,
    gifting: 8
  });
  assert.deepEqual(data.kidsGender, { women: false, men: false });
  assert.deepEqual(data.sareeGender, { women: true, men: false });
  assert.deepEqual(data.mensGender, { women: false, men: true });
  assert.deepEqual(data.legacy35Gender, { women: true, men: true, bridalJuttiWomen: true });
});

test('Strategy 1 additive sync plan resolves all 33 collisions cleanly and is idempotent', () => {
  const existingJson = JSON.stringify(
    EXISTING_35_IDS.map((id) => ({
      id,
      sku: `VY-${id.replace(/^vyo-/i, '').toUpperCase()}`,
      name: `Existing Catalog Item ${id}`
    }))
  );

  const report = runTsxJson(`
    import { buildAdditiveSyncPlan } from './src/data/historicalCatalogSync.ts';
    import { ORDERED_CATEGORIES } from './src/data/categories.ts';
    const existing = ${existingJson};
    const existingCategoryIds = ORDERED_CATEGORIES.map((c) => c.id);
    const plan = buildAdditiveSyncPlan(existing, existingCategoryIds);

    const afterSync = [
      ...existing,
      ...plan.directInserts.map((x) => ({ id: x.targetId, sku: x.targetSku, name: x.product.name })),
      ...plan.collisionRemappedInserts.map((x) => ({ id: x.targetId, sku: x.targetSku, name: x.product.name }))
    ];
    const idempotentPlan = buildAdditiveSyncPlan(afterSync, existingCategoryIds);

    const uniqueIds = new Set(afterSync.map((x) => x.id));
    const uniqueSkus = new Set(afterSync.map((x) => x.sku));
    console.log(JSON.stringify({
      existingProductCount: plan.existingProductCount,
      sourceCatalogCount: plan.sourceCatalogCount,
      directCount: plan.directInserts.length,
      collisionCount: plan.collisionRemappedInserts.length,
      totalPlanned: plan.totalPlannedProductInserts,
      categoryInserts: plan.categoryInserts.length,
      remappedSamples: plan.collisionRemappedInserts.slice(0, 3).map((x) => ({
        from: x.originalHistoricalId,
        to: x.targetId,
        sku: x.targetSku
      })),
      afterSyncTotal: afterSync.length,
      uniqueIdCount: uniqueIds.size,
      uniqueSkuCount: uniqueSkus.size,
      idempotentPlanned: idempotentPlan.totalPlannedProductInserts,
      idempotentSkipped: idempotentPlan.skippedAlreadyPresent.length
    }));
  `);

  assert.equal(report.existingProductCount, 35);
  assert.equal(report.sourceCatalogCount, 112);
  assert.equal(report.directCount, 79);
  assert.equal(report.collisionCount, 33);
  assert.equal(report.totalPlanned, 112);
  assert.equal(report.categoryInserts, 0);
  assert.equal(report.afterSyncTotal, 147);
  assert.equal(report.uniqueIdCount, 147);
  assert.equal(report.uniqueSkuCount, 147);
  assert.equal(report.idempotentPlanned, 0);
  assert.equal(report.idempotentSkipped, 112);
});

test('seedCatalogDefaults preserves existing DB records without partial backfill and seeds empty DB cleanly', () => {
  const existingDbPath = join(tmpdir(), `vyora-existing-${process.pid}.sqlite`);
  const emptyDbPath = join(tmpdir(), `vyora-empty-${process.pid}.sqlite`);
  cleanupSqliteFiles(existingDbPath);
  cleanupSqliteFiles(emptyDbPath);

  try {
    const existingResult = runTsxJson(`
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { seedCatalogDefaults } from './src/db/seed-catalog.ts';
      (async () => {
        const db = createSqliteAdapter({ databasePath: ${JSON.stringify(existingDbPath)} });
        await ensureSqliteSchema(db);
        const now = new Date().toISOString();
        await db.run(
          'INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          'vyo-fash-01',
          'fashion',
          'Existing Saree Preserved',
          12000,
          5,
          'VY-FASH-01',
          1,
          10,
          now,
          JSON.stringify({ id: 'vyo-fash-01', name: 'Existing Saree Preserved', category: 'fashion', subCategory: 'Banarasi & Silk Sarees', discountPrice: 12000, stockQuantity: 5 })
        );
        const res = await seedCatalogDefaults(db);
        const countRow = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM products');
        const existingRow = await db.get<{ name: string }>('SELECT name FROM products WHERE id = ?', 'vyo-fash-01');
        await db.close();
        console.log(JSON.stringify({ res, productCount: Number(countRow.count), preservedName: existingRow.name }));
      })().catch((err) => { console.error(err); process.exit(1); });
    `);

    assert.equal(existingResult.res.productsInserted, 0);
    assert.equal(existingResult.productCount, 1);
    assert.equal(existingResult.preservedName, 'Existing Saree Preserved');

    const emptyResult = runTsxJson(`
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { seedCatalogDefaults } from './src/db/seed-catalog.ts';
      (async () => {
        const db = createSqliteAdapter({ databasePath: ${JSON.stringify(emptyDbPath)} });
        await ensureSqliteSchema(db);
        const res = await seedCatalogDefaults(db);
        const countRow = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM products');
        const catRow = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM categories');
        await db.close();
        console.log(JSON.stringify({ res, productCount: Number(countRow.count), categoryCount: Number(catRow.count) }));
      })().catch((err) => { console.error(err); process.exit(1); });
    `);

    assert.equal(emptyResult.res.productsInserted, 112);
    assert.equal(emptyResult.productCount, 112);
    assert.equal(emptyResult.categoryCount, 12);
  } finally {
    cleanupSqliteFiles(existingDbPath);
    cleanupSqliteFiles(emptyDbPath);
  }
});
