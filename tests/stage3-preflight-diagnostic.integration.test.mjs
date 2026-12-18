import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const tsxPreflight = join(projectRoot, 'node_modules', 'tsx', 'dist', 'preflight.cjs');
const tsxLoaderUrl = pathToFileURL(join(projectRoot, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href;
const tsxNodeArgs = ['--require', tsxPreflight, '--import', tsxLoaderUrl];

const runTsxInlineTest = (script) => {
  const result = spawnSync(process.execPath, [...tsxNodeArgs, '--input-type=module', '-e', script], {
    cwd: projectRoot,
    encoding: 'utf8',
    timeout: 30_000
  });
  assert.equal(result.status, 0, `tsx execution failed:\n${result.stderr}\n${result.stdout}`);
};

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const startIsolatedServer = async ({ extraEnv = {} } = {}) => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `stage3-preflight-${process.pid}-${Date.now()}.sqlite`);
  const port = 37000 + Math.floor(Math.random() * 14000);
  const qaPreload = join(tmpdir(), `tsx-qa-preflight-${process.pid}-${port}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  let output = '';
  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test',
      DATABASE_PATH: dbPath,
      PORT: String(port),
      API_PORT: String(port),
      ...extraEnv
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  server.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });

  const origin = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (server.exitCode !== null) break;
    try {
      const response = await fetch(`${origin}/api/health`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // waiting for server startup
    }
    await delay(200);
  }
  assert.ok(ready, `Isolated server failed to start on ${origin}.\n${output}`);

  const stop = async () => {
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await Promise.race([
        new Promise((resolveExit) => server.once('exit', resolveExit)),
        delay(5000)
      ]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    cleanupSqliteFiles(dbPath);
    if (existsSync(qaPreload)) rmSync(qaPreload, { force: true });
  };

  return { origin, baseUrl: `${origin}/api`, dbPath, stop };
};

test('Read-only DbClient guard blocks all mutations, DDL, transactions, and stacked SQL', async () => {
  runTsxInlineTest(`
    import assert from 'node:assert/strict';
    import { assertReadOnlySql, createReadOnlyDbGuard } from './src/db/read-only-guard.ts';

    let innerWriteCalled = false;
    const mockClient = {
      dialect: 'postgres',
      async get() { return { ok: 1 }; },
      async all() { return []; },
      async run() {
        innerWriteCalled = true;
        return { changes: 1 };
      },
      async exec() {
        innerWriteCalled = true;
      },
      async transaction() {
        innerWriteCalled = true;
        throw new Error('Should not reach underlying transaction');
      },
      isInTransaction() { return false; },
      async getTableColumns() { return ['id']; },
      async getTableCount() { return 34; },
      async healthCheck() { return { provider: 'postgres', status: 'connected', tableCount: 34 }; },
      async close() {
        throw new Error('Guard close() must never close shared server pool');
      }
    };

    const guard = createReadOnlyDbGuard(mockClient);

    // Permitted read-only queries
    assert.deepEqual(await guard.db.get('SELECT 1 AS ok'), { ok: 1 });
    assert.deepEqual(await guard.db.all('/* read */ SELECT id FROM products ORDER BY id ASC'), []);
    assert.equal(guard.db.isInTransaction(), false);
    await guard.db.close();

    // Blocked write entry points
    await assert.rejects(() => guard.db.run('INSERT INTO products VALUES (1)'), /blocked/i);
    await assert.rejects(() => guard.db.exec('DROP TABLE products'), /blocked/i);
    await assert.rejects(() => guard.db.transaction(async () => 'x'), /blocked/i);

    // Blocked non-SELECT or stacked SQL passed via get()/all()
    const dangerousQueries = [
      'DELETE FROM products',
      "UPDATE users SET role = 'admin'",
      "INSERT INTO audit_logs (id) VALUES ('x')",
      'CREATE TABLE evil (id INT)',
      'ALTER TABLE products ADD COLUMN evil TEXT',
      'TRUNCATE TABLE orders',
      'SELECT 1; DELETE FROM users;',
      'WITH d AS (DELETE FROM orders RETURNING id) SELECT * FROM d',
      'DO $$ BEGIN PERFORM 1; END $$;',
      'SET statement_timeout = 0',
      'PRAGMA writable_schema = ON'
    ];

    for (const sql of dangerousQueries) {
      assert.throws(() => assertReadOnlySql(sql, 'postgres'), /blocked|only permits SELECT/i, \`Expected postgres guard to block: \${sql}\`);
      await assert.rejects(() => guard.db.get(sql), /blocked|only permits SELECT/i);
      await assert.rejects(() => guard.db.all(sql), /blocked|only permits SELECT/i);
    }

    assert.equal(innerWriteCalled, false, 'Underlying database write methods must never be invoked');
    assert.equal(guard.getStats().blockedWriteAttempts, 3 + dangerousQueries.length * 2);
  `);
});

test('GET /api/admin/diagnostics/stage3-preflight enforces Super Admin RBAC, no-cache, rate limit, secret redaction, and zero DB writes', async () => {
  const syntheticSecrets = {
    NEON_API_KEY: 'napi_super_secret_token_value_12345',
    RAZORPAY_KEY_SECRET: 'rzp_secret_super_value_98765',
    ADMIN_SETUP_TOKEN: 'setup_secret_token_value_54321'
  };

  const server = await startIsolatedServer({ extraEnv: syntheticSecrets });

  try {
    const apiCall = async (path, { method = 'GET', token, body, ip } = {}) => {
      const response = await fetch(`${server.baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(ip ? { 'X-Forwarded-For': ip } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
      const text = await response.text();
      let payload = {};
      try {
        payload = JSON.parse(text);
      } catch {
        payload = {};
      }
      return { status: response.status, headers: response.headers, text, payload };
    };

    const assertNoCacheAndNoSecrets = (res) => {
      assert.equal(
        res.headers.get('cache-control'),
        'no-store, no-cache, must-revalidate, private',
        'Diagnostic route must disable caching cleanly'
      );
      assert.equal(res.headers.get('pragma'), 'no-cache');
      assert.equal(res.headers.get('expires'), '0');
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      for (const secretVal of Object.values(syntheticSecrets)) {
        assert.ok(!res.text.includes(secretVal), 'Response body must never leak secret values');
      }
    };

    // 1. Unauthenticated request -> 401 + no-cache
    const unauthRes = await apiCall('/admin/diagnostics/stage3-preflight');
    assert.equal(unauthRes.status, 401);
    assertNoCacheAndNoSecrets(unauthRes);

    // 2. Customer account -> 403
    const custSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: {
        name: 'Preflight Customer',
        email: 'preflight.customer@vyora.invalid',
        password: 'StrongPassword123!'
      }
    });
    assert.equal(custSignup.status, 201);
    const custRes = await apiCall('/admin/diagnostics/stage3-preflight', {
      token: custSignup.payload.sessionToken
    });
    assert.equal(custRes.status, 403);
    assertNoCacheAndNoSecrets(custRes);

    // 3. Log in as Super Admin and create every non-super_admin staff role (plus 'admin' sub-role)
    const superLogin = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(superLogin.status, 200);
    const superToken = superLogin.payload.sessionToken;

    const blockedRoles = [
      'order_manager',
      'inventory_manager',
      'customer_support',
      'content_manager',
      'analyst',
      'admin'
    ];
    for (const staffRole of blockedRoles) {
      const email = `preflight.${staffRole}@vyora.invalid`;
      const password = 'StaffStrongPassword123!';
      const created = await apiCall('/admin/staff', {
        method: 'POST',
        token: superToken,
        body: { name: `QA ${staffRole}`, email, staffRole, password }
      });
      assert.equal(created.status, 201, `Creating staff role ${staffRole} must succeed`);

      const staffLogin = await apiCall('/auth/admin/login', {
        method: 'POST',
        body: { identity: email, password }
      });
      assert.equal(staffLogin.status, 200);

      const forbiddenRes = await apiCall('/admin/diagnostics/stage3-preflight', {
        token: staffLogin.payload.sessionToken
      });
      assert.equal(
        forbiddenRes.status,
        403,
        `Non-super_admin role "${staffRole}" must receive 403 on stage3-preflight`
      );
      assertNoCacheAndNoSecrets(forbiddenRes);
    }

    // 4. Snapshot exact row counts across all tables BEFORE Super Admin preflight calls
    const snapshotDbState = () => {
      const inspectDb = new DatabaseSync(server.dbPath, { readOnly: true });
      try {
        const tables = inspectDb
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
          .all()
          .map((r) => r.name);
        const counts = {};
        for (const tbl of tables) {
          counts[tbl] = inspectDb.prepare(`SELECT COUNT(*) AS c FROM "${tbl}"`).get().c;
        }
        const productHashes = inspectDb
          .prepare('SELECT id, sku, price, stock, is_active, updated_at, data_json FROM products ORDER BY id ASC')
          .all();
        const userHashes = inspectDb
          .prepare('SELECT id, email, role, staff_role, password_hash, updated_at FROM users ORDER BY id ASC')
          .all();
        return { counts, productHashes, userHashes };
      } finally {
        inspectDb.close();
      }
    };

    const beforeSnapshot = snapshotDbState();

    // 5. Super Admin call -> 200, read-only, Razorpay test mode, Stage 3 apply=false, Seeder run twice idempotent
    const okRes = await apiCall('/admin/diagnostics/stage3-preflight', {
      token: superToken
    });
    assert.equal(okRes.status, 200, `Expected 200 for Super Admin, got ${okRes.status}: ${okRes.text}`);
    assertNoCacheAndNoSecrets(okRes);

    const report = okRes.payload;
    assert.equal(report.ok, true);
    assert.equal(report.readOnly, true);
    assert.equal(report.writesExecuted, 0);
    assert.equal(report.razorpayMode, 'test');
    assert.equal(report.envStatus.NEON_API_KEY, 'CONFIGURED');
    assert.equal(report.envStatus.DATABASE_URL, 'MISSING');
    assert.equal(report.envStatus.VYORA_FORBIDDEN_PROD_HOSTS, 'MISSING');
    assert.equal(report.stage3CatalogDryRun.mode, 'dry-run');
    assert.equal(report.stage3CatalogDryRun.appliedCounts, null);
    assert.equal(report.seederDryRun.mode, 'merge_missing');
    assert.equal(report.seederDryRun.withStaffRequested, false);
    assert.equal(report.seederDryRun.idempotent, true);
    assert.equal(report.seederDryRun.run1.dryRun, true);
    assert.equal(report.seederDryRun.run2.dryRun, true);
    assert.equal(report.seederDryRun.run1.plannedInsertsByTable.users_staff, 0);
    assert.deepEqual(
      report.seederDryRun.run1.plannedInsertsByTable,
      report.seederDryRun.run2.plannedInsertsByTable
    );
    assert.equal(report.writeGuard.readOnlyEnforced, true);
    assert.equal(report.writeGuard.blockedWriteAttempts, 0);
    assert.ok(report.writeGuard.readQueriesExecuted > 0);

    // 6. Verify ZERO database mutations occurred across all tables and rows
    const afterSnapshot = snapshotDbState();
    assert.deepEqual(afterSnapshot.counts, beforeSnapshot.counts, 'Table counts must remain completely unchanged');
    assert.deepEqual(afterSnapshot.productHashes, beforeSnapshot.productHashes, 'Products must remain byte-for-byte unchanged');
    assert.deepEqual(afterSnapshot.userHashes, beforeSnapshot.userHashes, 'Users and admin credentials must remain byte-for-byte unchanged');

    // 7. Rate limit enforcement (max 10 requests / 15 min per user) -> 11th request returns 429
    for (let i = 2; i <= 10; i += 1) {
      const r = await apiCall('/admin/diagnostics/stage3-preflight', { token: superToken });
      assert.equal(r.status, 200, `Request #${i} within limit should succeed`);
      assert.equal(r.headers.get('x-ratelimit-limit'), '10');
      assert.equal(r.headers.get('x-ratelimit-remaining'), String(10 - i));
    }
    const throttled = await apiCall('/admin/diagnostics/stage3-preflight', { token: superToken });
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get('retry-after')) >= 1, '429 must include Retry-After');
    assertNoCacheAndNoSecrets(throttled);
  } finally {
    await server.stop();
  }
});

test('runStage3PreflightDiagnostics verifies Neon project, recovery branch, endpoint, database, and scrubs postgres credentials', async () => {
  runTsxInlineTest(`
    import assert from 'node:assert/strict';
    import { runStage3PreflightDiagnostics, scrubDiagnosticText } from './src/db/stage3-preflight.ts';
    import { VYORA_CORE_TABLES, VYORA_EXPECTED_INDEXES } from './src/db/schema-postgres.ts';
    import { INITIAL_PRODUCTS } from './src/data/products.ts';

    const baseline35Specs = [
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
    const sampleExistingRows = baseline35Specs.map((spec, idx) => {
      const template = INITIAL_PRODUCTS[idx];
      const prod = { ...template, id: spec.id, sku: spec.sku, category: spec.category, name: spec.name, isActive: true };
      return {
        id: spec.id,
        category: spec.category,
        name: spec.name,
        price: Number(prod.discountPrice),
        stock: Number(prod.stockQuantity),
        sku: spec.sku,
        is_active: 1,
        low_stock_threshold: prod.lowStockThreshold ?? 10,
        updated_at: '2026-12-07T00:00:00.000Z',
        data_json: JSON.stringify(prod)
      };
    });

    const secretEnv = {
      DATABASE_URL:
        'postgresql://vyora_secret_user:UltraSecretPgPass123!@ep-recovery-branch-123456.us-east-2.aws.neon.tech/neondb?sslmode=require',
      NEON_PROJECT_ID: 'polished-queen-21260438',
      NEON_API_KEY: 'napi_secret_control_plane_token_999',
      VYORA_EXPECTED_PG_HOST: 'ep-recovery-branch-123456.us-east-2.aws.neon.tech',
      VYORA_EXPECTED_PG_DB: 'neondb',
      VYORA_FORBIDDEN_PROD_HOSTS: 'ep-main-prod-001.us-east-2.aws.neon.tech',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_abc123'
    };

    let mutatingCallCount = 0;
    const fakePgDb = {
      dialect: 'postgres',
      async get(sql) {
        if (/HAVING COUNT\\(\\*\\)/i.test(sql)) return { count: 0 };
        if (/LEFT JOIN/i.test(sql)) return { count: 0 };
        if (/current_database\\(\\)/i.test(sql)) return { db_name: 'neondb', db_role: 'neondb_owner' };
        if (/FROM users/i.test(sql) && /COUNT/i.test(sql) && /role = 'customer'/i.test(sql)) return { count: 9 };
        if (/FROM users/i.test(sql) && /COUNT/i.test(sql) && /staff/i.test(sql) && !/staff-vy-%/i.test(sql)) return { count: 2 };
        if (/FROM users/i.test(sql) && /COUNT/i.test(sql)) return { count: 11 };
        if (/FROM orders/i.test(sql) && /COUNT/i.test(sql) && !/NOT LIKE/i.test(sql)) return { count: 14 };
        if (/FROM products/i.test(sql) && /vyo-hist-/i.test(sql)) return { count: 0 };
        if (/FROM products/i.test(sql) && /COUNT/i.test(sql) && /is_active/i.test(sql) && /<> 0/i.test(sql)) return { count: 35 };
        if (/FROM products/i.test(sql) && /COUNT/i.test(sql) && /is_active/i.test(sql) && /= 0/i.test(sql)) return { count: 0 };
        if (/FROM products/i.test(sql) && /COUNT/i.test(sql) && !/stock/i.test(sql)) return { count: 35 };
        if (/FROM categories/i.test(sql) && /COUNT/i.test(sql)) return { count: 12 };
        return { count: 0 };
      },
      async all(sql) {
        if (/FROM information_schema\\.tables/i.test(sql)) {
          return VYORA_CORE_TABLES.map((table_name) => ({ table_name }));
        }
        if (/FROM pg_indexes/i.test(sql)) {
          return VYORA_EXPECTED_INDEXES.map((indexname) => ({ indexname }));
        }
        if (/FROM products/i.test(sql)) {
          return sampleExistingRows;
        }
        if (/FROM categories/i.test(sql)) {
          return Array.from(new Set(sampleExistingRows.map((r) => r.category))).map((id) => ({ id }));
        }
        return [];
      },
      async run() { mutatingCallCount += 1; return { changes: 1 }; },
      async exec() { mutatingCallCount += 1; },
      async transaction() { mutatingCallCount += 1; throw new Error('blocked'); },
      isInTransaction() { return false; },
      async getTableColumns() { return ['id']; },
      async getTableCount() { return VYORA_CORE_TABLES.length; },
      async healthCheck() {
        return { provider: 'postgres', status: 'connected', tableCount: VYORA_CORE_TABLES.length };
      },
      async close() {}
    };

    const mockNeonFetch = async (url) => {
      const target = String(url);
      if (target.endsWith('/projects/polished-queen-21260438')) {
        return new Response(
          JSON.stringify({
            project: { id: 'polished-queen-21260438', name: 'vyora-db' }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.endsWith('/branches')) {
        return new Response(
          JSON.stringify({
            branches: [
              { id: 'br-main-prod-001', name: 'main', primary: true, default: true },
              {
                id: 'br-damp-sky-befun63v',
                name: 'pre-stage3-backup-2026-12-16',
                primary: false,
                default: false,
                current_state: 'ready',
                protected: false
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.endsWith('/branches/br-damp-sky-befun63v')) {
        return new Response(
          JSON.stringify({
            branch: {
              id: 'br-damp-sky-befun63v',
              name: 'pre-stage3-backup-2026-12-16',
              primary: false,
              default: false,
              current_state: 'ready',
              protected: false,
              parent_id: 'br-main-prod-001',
              created_at: '2026-12-16T10:00:00Z',
              expires_at: null
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.endsWith('/endpoints')) {
        return new Response(
          JSON.stringify({
            endpoints: [
              {
                id: 'ep-main-prod-001',
                branch_id: 'br-main-prod-001',
                host: 'ep-main-prod-001.us-east-2.aws.neon.tech',
                current_state: 'active',
                disabled: false
              },
              {
                id: 'ep-recov-stage3-123',
                branch_id: 'br-damp-sky-befun63v',
                host: 'ep-recovery-branch-123456.us-east-2.aws.neon.tech',
                current_state: 'active',
                disabled: false
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.endsWith('/branches/br-damp-sky-befun63v/databases')) {
        return new Response(
          JSON.stringify({
            databases: [{ name: 'neondb', owner_name: 'neondb_owner' }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    };

    const readEnv = (key) => secretEnv[key] ?? '';
    const result = await runStage3PreflightDiagnostics({
      db: fakePgDb,
      readEnv,
      razorpayMode: 'test',
      usesLegacyCmsSettingsSchema: false,
      fetchFn: mockNeonFetch
    });

    assert.equal(mutatingCallCount, 0);
    assert.equal(result.ok, true);
    assert.equal(result.readOnly, true);
    assert.equal(result.writesExecuted, 0);
    assert.equal(result.razorpayMode, 'test');
    assert.deepEqual(result.envStatus, {
      DATABASE_URL: 'CONFIGURED',
      NEON_PROJECT_ID: 'CONFIGURED',
      NEON_API_KEY: 'CONFIGURED',
      VYORA_EXPECTED_PG_HOST: 'CONFIGURED',
      VYORA_EXPECTED_PG_DB: 'CONFIGURED',
      VYORA_FORBIDDEN_PROD_HOSTS: 'CONFIGURED'
    });
    assert.equal(result.targetVerification.verified, true);
    assert.equal(result.targetVerification.projectIdMatched, true);
    assert.equal(result.targetVerification.projectNameMatched, true);
    assert.equal(result.targetVerification.branchIdMatched, true);
    assert.equal(result.targetVerification.branchNameMatched, true);
    assert.equal(result.targetVerification.neonProjectId, 'polished-queen-21260438');
    assert.equal(result.targetVerification.recoveryBranchId, 'br-damp-sky-befun63v');
    assert.equal(result.targetVerification.recoveryBranchName, 'pre-stage3-backup-2026-12-16');
    assert.equal(result.targetVerification.endpointId, 'ep-recov-stage3-123');
    assert.equal(
      result.targetVerification.endpointHost,
      'ep-recovery-branch-123456.us-east-2.aws.neon.tech'
    );
    assert.equal(result.targetVerification.endpointHostMatched, true);
    assert.equal(result.targetVerification.databaseName, 'neondb');
    assert.equal(result.targetVerification.databaseNameMatched, true);
    assert.equal(result.targetVerification.databaseRole, 'neondb_owner');
    assert.equal(result.targetVerification.databaseRoleMatched, true);
    assert.equal(result.targetVerification.productionHostCheckPerformed, true);
    assert.equal(result.targetVerification.neonDetails?.projectName, 'vyora-db');
    assert.equal(result.targetVerification.neonDetails?.branchState, 'ready');
    assert.equal(result.targetVerification.neonDetails?.branchExpirationStatus, 'never_expires');
    assert.equal(result.targetVerification.neonDetails?.databaseVerifiedOnBranch, true);
    assert.equal(result.targetVerification.neonDetails?.databaseRoleMatchedOnBranch, true);
    assert.equal(result.targetVerification.neonDetails?.restorable, true);
    assert.equal(result.databaseHealth.tableRowCounts?.products, 35);
    assert.equal(result.databaseHealth.tableRowCounts?.categories, 12);
    assert.equal(result.stage3CatalogDryRun.catalogEligibility.invalidCount, 0);
    assert.equal(result.stage3CatalogDryRun.remappedCollisionCount, 33);
    assert.equal(result.stage3CatalogDryRun.plannedInsertCount, 112);

    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes('UltraSecretPgPass123!'), 'Must never expose DB password');
    assert.ok(!serialized.includes('vyora_secret_user'), 'Must never expose DB username');
    assert.ok(!serialized.includes('napi_secret_control_plane_token_999'), 'Must never expose Neon API key');
    assert.ok(!serialized.includes('rzp_test_secret_abc123'), 'Must never expose Razorpay secret');

    // Verify scrubDiagnosticText handles leaked URI + API key + DB password in thrown error
    const scrubbed = scrubDiagnosticText(
      \`Failed connecting \${secretEnv.DATABASE_URL} with Bearer \${secretEnv.NEON_API_KEY}\`,
      readEnv
    );
    assert.ok(!scrubbed.includes('UltraSecretPgPass123!'));
    assert.ok(!scrubbed.includes('vyora_secret_user'));
    assert.ok(!scrubbed.includes(secretEnv.NEON_API_KEY));
  `);
});

const loadPlaywright = async () => {
  for (const candidate of [
    'playwright',
    '/usr/local/share/bun-global/node_modules/playwright/index.mjs'
  ]) {
    try {
      return await import(candidate);
    } catch {
      // try next candidate
    }
  }
  throw new Error('Playwright is required for AdminSecuritySettings UI preflight verification.');
};

test('AdminSecuritySettings UI renders Stage 3 preflight diagnostic only for Super Admin and keeps execution read-only', async () => {
  const { chromium } = await loadPlaywright();
  const server = await startIsolatedServer({
    extraEnv: { NEON_API_KEY: 'napi_ui_test_secret_999' }
  });
  const browser = await chromium.launch({ headless: true });

  try {
    const apiCall = async (path, { method = 'GET', token, body } = {}) => {
      const response = await fetch(`${server.baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
      const payload = await response.json().catch(() => ({}));
      return { status: response.status, payload };
    };

    const superLogin = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(superLogin.status, 200);
    const superToken = superLogin.payload.sessionToken;

    const regularAdminRes = await apiCall('/admin/staff', {
      method: 'POST',
      token: superToken,
      body: {
        name: 'UI Regular Admin',
        email: 'ui.regular.admin@vyora.invalid',
        password: 'RegularAdminPass#2026',
        staffRole: 'admin'
      }
    });
    assert.equal(regularAdminRes.status, 201);

    const custSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: {
        name: 'UI Customer',
        email: 'ui.customer@vyora.invalid',
        password: 'CustomerPass#2026'
      }
    });
    assert.equal(custSignup.status, 201);

    // Snapshot product count before UI execution
    const beforeDb = new DatabaseSync(server.dbPath, { readOnly: true });
    const beforeProductCount = beforeDb.prepare('SELECT COUNT(*) AS c FROM products').get().c;
    beforeDb.close();

    // 1. Super Admin -> sees & runs Stage 3 preflight diagnostic cleanly
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', 'demo.admin@vyora.local');
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', 'VyoraDemo@2026');
      await page.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await page.waitForSelector('.vyora-admin-shell .admin-sidebar nav button', { timeout: 10000 });

      await page.locator('.vyora-admin-shell .admin-sidebar nav button', { hasText: 'General settings' }).click();
      await page.waitForSelector('[data-testid="superadmin-stage3-preflight"]', { timeout: 8000 });
      await page.locator('[data-testid="run-stage3-preflight-btn"]').click();

      await page.waitForSelector('[data-testid="stage3-preflight-status"]', { timeout: 10000 });
      const statusText = await page.locator('[data-testid="stage3-preflight-status"]').textContent();
      assert.equal(statusText?.trim(), 'HTTP 200');

      const jsonText = await page.locator('[data-testid="stage3-preflight-json"]').textContent();
      assert.ok(jsonText && jsonText.length > 50, 'Preflight JSON output must render in UI');
      assert.ok(!jsonText.includes('napi_ui_test_secret_999'), 'Preflight UI must never render secret values');
      const parsed = JSON.parse(jsonText);
      assert.equal(parsed.readOnly, true);
      assert.equal(parsed.writesExecuted, 0);
      assert.equal(parsed.razorpayMode, 'test');

      // Ensure no preflight payload is persisted in localStorage or sessionStorage
      const storageDump = await page.evaluate(() => ({
        local: JSON.stringify(window.localStorage),
        session: JSON.stringify(window.sessionStorage)
      }));
      assert.ok(!storageDump.local.includes('stage3CatalogDryRun'), 'Preflight JSON must not be saved to localStorage');
      assert.ok(!storageDump.session.includes('stage3CatalogDryRun'), 'Preflight JSON must not be saved to sessionStorage');

      await ctx.close();
    }

    // 2. Non-Super-Admin ('admin' sub-role with manage_settings) -> Security settings visible, preflight card hidden
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', 'ui.regular.admin@vyora.invalid');
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', 'RegularAdminPass#2026');
      await page.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await page.waitForSelector('.vyora-admin-shell .admin-sidebar nav button', { timeout: 10000 });

      await page.locator('.vyora-admin-shell .admin-sidebar nav button', { hasText: 'General settings' }).click();
      await page.waitForSelector('text=Security settings', { timeout: 8000 });
      assert.equal(
        await page.locator('[data-testid="superadmin-stage3-preflight"]').count(),
        0,
        'Non-Super-Admin must never see the Stage 3 preflight diagnostic panel'
      );
      await ctx.close();
    }

    // 3. Customer -> blocked from Admin UI & preflight card absent
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(`${server.origin}/`, { waitUntil: 'networkidle' });
      await page.locator('button[data-testid="select-customer-login"]').click();
      await page.fill('section[aria-labelledby="customer-auth-title"] input[autocomplete="username"]', 'ui.customer@vyora.invalid');
      await page.fill('section[aria-labelledby="customer-auth-title"] input[autocomplete="current-password"]', 'CustomerPass#2026');
      await page.click('section[aria-labelledby="customer-auth-title"] button[type="submit"]');
      await page.waitForSelector('header button[aria-label="My account profile"]', { timeout: 8000 });
      await page.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      assert.equal(await page.locator('[data-testid="superadmin-stage3-preflight"]').count(), 0);
      await ctx.close();
    }

    const afterDb = new DatabaseSync(server.dbPath, { readOnly: true });
    const afterProductCount = afterDb.prepare('SELECT COUNT(*) AS c FROM products').get().c;
    afterDb.close();
    assert.equal(afterProductCount, beforeProductCount, 'UI diagnostic run must not alter DB product counts');
  } finally {
    await browser.close();
    await server.stop();
  }
});
