import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const runTsxScript = (script) => {
  const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8'
  });
  return JSON.parse(out.trim().split('\n').pop());
};

test('AdminDashboard persists cleared model3dUrl as empty string instead of stripping the key', () => {
  const src = readFileSync(join(process.cwd(), 'src/components/admin/AdminDashboard.tsx'), 'utf8');
  assert.match(src, /const cleanModelUrl = \(draft\.model3dUrl \|\| ''\)\.trim\(\);/);
  assert.match(src, /model3dUrl:\s*cleanModelUrl,/);
  assert.doesNotMatch(src, /model3dUrl:\s*cleanModelUrl\s*\|\|\s*undefined/);
});

test('seedCatalogDefaults preserves distinction between uninitialized, explicitly cleared, and custom model3dUrl across restarts', () => {
  const dbPath = join(tmpdir(), `vyora-model3d-persist-${process.pid}-${Date.now()}.sqlite`);
  try {
    const result = runTsxScript(`
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { seedCatalogDefaults } from './src/db/seed-catalog.ts';
      import { INITIAL_PRODUCTS } from './src/data/products.ts';

      const dbPath = ${JSON.stringify(dbPath)};
      const db = createSqliteAdapter({ databasePath: dbPath });
      await ensureSqliteSchema(db);

      const getProd = (id) => INITIAL_PRODUCTS.find((p) => p.id === id);
      const insertRow = async (prod, overrides, deleteModelKey = false) => {
        const payload = { ...prod, ...overrides };
        if (deleteModelKey) delete payload.model3dUrl;
        await db.run(
          \`INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`,
          prod.id,
          prod.category,
          prod.name,
          prod.discountPrice,
          prod.stockQuantity,
          'VY-' + prod.id.replace(/^vyo-/i, '').toUpperCase(),
          1,
          10,
          '2026-12-01T00:00:00.000Z',
          JSON.stringify(payload)
        );
      };

      // Case 1: uninitialized (model3dUrl key omitted) -> eligible for default seed backfill
      await insertRow(getProd('vyo-home-01'), {}, true);
      // Case 2a: explicitly cleared via AdminDashboard (empty string "") -> must stay ""
      await insertRow(getProd('vyo-bags-01'), { model3dUrl: '' });
      // Case 2b: explicitly cleared via null -> must stay null
      await insertRow(getProd('vyo-elec-07'), { model3dUrl: null });

      // Simulate server restart #1
      await seedCatalogDefaults(db);

      // Case 3: update vyo-home-01 to a custom admin URL, then simulate server restart #2
      const homeAfterFirst = JSON.parse(
        (await db.get('SELECT data_json FROM products WHERE id = ?', 'vyo-home-01')).data_json
      );
      const customUrl = 'https://cdn.example.com/custom-urli.glb';
      const homeWithCustom = { ...homeAfterFirst, model3dUrl: customUrl };
      await db.run('UPDATE products SET data_json = ? WHERE id = ?', JSON.stringify(homeWithCustom), 'vyo-home-01');

      // Simulate server restart #2 (backfill must NOT overwrite custom URL or cleared values)
      await seedCatalogDefaults(db);

      const read = async (id) => {
        const row = await db.get('SELECT price, stock, data_json FROM products WHERE id = ?', id);
        return { price: row.price, stock: row.stock, data: JSON.parse(row.data_json) };
      };

      const homeAfterSecond = await read('vyo-home-01');
      const bagsAfterSecond = await read('vyo-bags-01');
      const elecAfterSecond = await read('vyo-elec-07');
      await db.close();

      console.log(JSON.stringify({
        homeFirstUrl: homeAfterFirst.model3dUrl,
        homeSecondHasOwn: Object.prototype.hasOwnProperty.call(homeAfterSecond.data, 'model3dUrl'),
        homeSecondUrl: homeAfterSecond.data.model3dUrl,
        homePrice: homeAfterSecond.price,
        homeStock: homeAfterSecond.stock,
        bagsHasOwn: Object.prototype.hasOwnProperty.call(bagsAfterSecond.data, 'model3dUrl'),
        bagsUrl: bagsAfterSecond.data.model3dUrl,
        bagsPrice: bagsAfterSecond.price,
        elecHasOwn: Object.prototype.hasOwnProperty.call(elecAfterSecond.data, 'model3dUrl'),
        elecUrl: elecAfterSecond.data.model3dUrl,
        elecPrice: elecAfterSecond.price,
        expectedHomeDefault: getProd('vyo-home-01').model3dUrl,
        expectedHomePrice: getProd('vyo-home-01').discountPrice,
        expectedHomeStock: getProd('vyo-home-01').stockQuantity,
        expectedBagsPrice: getProd('vyo-bags-01').discountPrice,
        expectedElecPrice: getProd('vyo-elec-07').discountPrice
      }));
    `);

    // Uninitialized row received default seed backfill on restart #1
    assert.equal(result.homeFirstUrl, result.expectedHomeDefault);
    // Custom admin URL survived restart #2
    assert.equal(result.homeSecondHasOwn, true);
    assert.equal(result.homeSecondUrl, 'https://cdn.example.com/custom-urli.glb');
    // Explicitly cleared empty string survived restarts #1 and #2
    assert.equal(result.bagsHasOwn, true);
    assert.equal(result.bagsUrl, '');
    // Explicitly cleared null survived restarts #1 and #2
    assert.equal(result.elecHasOwn, true);
    assert.equal(result.elecUrl, null);
    // Prices and stock remain untouched
    assert.equal(result.homePrice, result.expectedHomePrice);
    assert.equal(result.homeStock, result.expectedHomeStock);
    assert.equal(result.bagsPrice, result.expectedBagsPrice);
    assert.equal(result.elecPrice, result.expectedElecPrice);

    // Confirm ProductMedia3DViewer visibility rule disables 3D for cleared values and enables for URLs
    const hasModel3D = (url) => Boolean(url && /\.(glb|gltf)(\?.*)?$/i.test(url));
    assert.equal(hasModel3D(result.bagsUrl), false);
    assert.equal(hasModel3D(result.elecUrl), false);
    assert.equal(hasModel3D(result.homeFirstUrl), true);
    assert.equal(hasModel3D(result.homeSecondUrl), true);
  } finally {
    for (const suffix of ['', '-wal', '-shm']) {
      rmSync(dbPath + suffix, { force: true });
    }
  }
});

test('fresh empty database still seeds the exact 3 default model3dUrl mappings', () => {
  const dbPath = join(tmpdir(), `vyora-model3d-fresh-${process.pid}-${Date.now()}.sqlite`);
  try {
    const result = runTsxScript(`
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
      import { seedCatalogDefaults } from './src/db/seed-catalog.ts';

      const dbPath = ${JSON.stringify(dbPath)};
      const db = createSqliteAdapter({ databasePath: dbPath });
      await ensureSqliteSchema(db);
      await seedCatalogDefaults(db);
      const rows = await db.all('SELECT id, data_json FROM products ORDER BY id');
      await db.close();

      const with3d = rows
        .map((r) => ({ id: r.id, model3dUrl: JSON.parse(r.data_json).model3dUrl }))
        .filter((r) => Boolean(r.model3dUrl));
      console.log(JSON.stringify({ total: rows.length, with3d }));
    `);

    assert.equal(result.total, 112);
    assert.deepEqual(result.with3d, [
      { id: 'vyo-bags-01', model3dUrl: '/models/leather-duffel-bag.glb' },
      { id: 'vyo-elec-07', model3dUrl: '/models/turntable-record-player.glb' },
      { id: 'vyo-home-01', model3dUrl: '/models/brass_pot_02/brass_pot_02_1k.gltf' }
    ]);
  } finally {
    for (const suffix of ['', '-wal', '-shm']) {
      rmSync(dbPath + suffix, { force: true });
    }
  }
});
