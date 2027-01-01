import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxPreflight = join(projectRoot, 'node_modules', 'tsx', 'dist', 'preflight.cjs');
const tsxLoaderUrl = pathToFileURL(join(projectRoot, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href;
const tsxNodeArgs = ['--require', tsxPreflight, '--import', tsxLoaderUrl];

const removeFileWithRetry = async (targetPath, { maxAttempts = 10, baseDelayMs = 25 } = {}) => {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (!existsSync(targetPath)) return;
    try {
      rmSync(targetPath, { force: true });
      return;
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      await delay(baseDelayMs * attempt);
    }
  }
};

const cleanupSqliteFiles = async (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    await removeFileWithRetry(`${dbPath}${suffix}`);
  }
};

const runCliScript = (scriptPath, { args = [], env = {} } = {}) =>
  spawnSync(process.execPath, [...tsxNodeArgs, scriptPath, ...args], {
    cwd: projectRoot,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 60_000
  });

const startServer = async ({ name, dbPath, adminEmail, adminPassword }) => {
  const port = 39000 + Math.floor(Math.random() * 12000);
  const preload = join(tmpdir(), `tsx-fin-${name}-${process.pid}-${port}.cjs`);
  writeFileSync(
    preload,
    [
      "const os = require('node:os');",
      "os.userInfo = () => ({ username: 'qa' });",
      "process.on('message', (msg) => {",
      "  if (msg === 'vyora:test:shutdown') process.emit('SIGTERM', 'SIGTERM');",
      '});',
      ''
    ].join('\n')
  );

  let output = '';
  const childEnv = {
    ...process.env,
    NODE_ENV: 'production',
    VYORA_TEST_MODE: '0',
    VYORA_DEMO_MODE: '1',
    RAZORPAY_MODE: 'test',
    DATABASE_PATH: dbPath,
    ADMIN_EMAIL: adminEmail,
    ADMIN_INITIAL_PASSWORD: adminPassword,
    PORT: String(port),
    API_PORT: String(port)
  };
  delete childEnv.DATABASE_URL;
  delete childEnv.RAZORPAY_KEY_ID;
  delete childEnv.RAZORPAY_KEY_SECRET;
  delete childEnv.SMTP_HOST;

  const child = spawn(process.execPath, ['--require', preload, ...tsxNodeArgs, 'server.ts'], {
    cwd: projectRoot,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc']
  });
  child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });

  const closedPromise = new Promise((resolveClose) => {
    child.once('close', () => resolveClose());
  });

  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      let signaled = false;
      if (child.connected) {
        try {
          child.send('vyora:test:shutdown');
          signaled = true;
        } catch {
          // fall back to SIGTERM
        }
      }
      if (!signaled) {
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
      const closed = await Promise.race([
        closedPromise.then(() => true),
        delay(5000).then(() => false)
      ]);
      if (!closed && child.exitCode === null && child.signalCode === null) {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        await Promise.race([closedPromise, delay(3000)]);
      }
    }
    if (child.connected) {
      try {
        child.disconnect();
      } catch {
        // ignore
      }
    }
    await removeFileWithRetry(preload);
  };

  const origin = `http://127.0.0.1:${port}`;
  let ready = false;
  try {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (child.exitCode !== null) break;
      try {
        const res = await fetch(`${origin}/api/health`, { headers: { Connection: 'close' } });
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        // waiting for startup
      }
      await delay(200);
    }
    assert.ok(ready, `Server failed to start on ${origin}.\n${output}`);
  } catch (err) {
    await stop();
    throw err;
  }

  return { origin, baseUrl: `${origin}/api`, stop };
};

const apiCall = async (baseUrl, path, { method = 'GET', token, body, origin } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Connection: 'close',
      ...(origin ? { Origin: origin } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
};

const buildDynamicDates = () => {
  const now = new Date();
  const currentMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(now.getUTCDate(), 12), 10, 0, 0));
  const previousMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15, 11, 30, 0));
  const currentMonthKey = `${currentMonthDate.getUTCFullYear()}-${String(currentMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const previousMonthKey = `${previousMonthDate.getUTCFullYear()}-${String(previousMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;
  return {
    currentIso: currentMonthDate.toISOString(),
    previousIso: previousMonthDate.toISOString(),
    currentMonthKey,
    previousMonthKey
  };
};

const initIsolatedDb = (dbPath, adminEmail, adminPassword) => {
  const cliEnv = {
    DATABASE_URL: '',
    DATABASE_PATH: dbPath,
    ADMIN_EMAIL: adminEmail,
    ADMIN_INITIAL_PASSWORD: adminPassword
  };
  const initRes = runCliScript('scripts/db-init.ts', { args: ['--confirm', '--seed-catalog'], env: cliEnv });
  assert.equal(initRes.status, 0, `db-init failed: ${initRes.stderr}`);
  const ensureRes = runCliScript('scripts/ensure-single-admin.ts', {
    args: [`--email=${adminEmail}`, '--name=Super Admin'],
    env: cliEnv
  });
  assert.equal(ensureRes.status, 0, `ensure-single-admin failed: ${ensureRes.stderr}`);
};

const insertGenuineDataset = (db, dates) => {
  const products = db.prepare('SELECT id, category, name, price, data_json FROM products ORDER BY id LIMIT 2').all();
  assert.equal(products.length, 2);
  const p1Data = JSON.parse(products[0].data_json);
  const p2Data = JSON.parse(products[1].data_json);

  // Two genuine customers, including a live customer using @example.in (must NOT be flagged as demo)
  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, addresses_json, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'customer', ?, '[]', 1, ?, ?)
  `).run('live-cust-sakshi', 'Sakshi Live', 'sakshi.patil@example.in', '9822000001', 'salt:hash1', 'Gold', dates.previousIso, dates.previousIso);

  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, addresses_json, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'customer', ?, '[]', 1, ?, ?)
  `).run('live-cust-rohan', 'Rohan Genuine', 'rohan.mehta@customer.in', '9822000002', 'salt:hash2', 'Silver', dates.currentIso, dates.currentIso);

  // Order 1 (current month): Paid & Delivered Razorpay TEST-mode order (VYO-*, order_sim_<hex>, pay_sim_<hex>) with coupon ROYAL10
  const order1Payload = {
    id: 'VYO-TESTMODE-0001',
    userId: 'live-cust-sakshi',
    customerName: 'Sakshi Live',
    customerEmail: 'sakshi.patil@example.in',
    customerPhone: '9822000001',
    items: [
      { productId: products[0].id, name: products[0].name, category: products[0].category, price: 3000, quantity: 2, image: p1Data.primaryImage || '' }
    ],
    subtotal: 6000,
    discount: 0,
    couponCode: 'ROYAL10',
    couponDiscount: 600,
    total: 5400,
    paymentMethod: 'UPI',
    paymentStatus: 'Partially Refunded',
    paymentOrderId: 'order_sim_a1b2c3d4e5f6',
    paymentId: 'pay_sim_a1b2c3d4e5f6',
    status: 'delivered',
    date: dates.currentIso,
    createdAt: dates.currentIso
  };
  db.prepare('INSERT INTO orders (id, user_id, status, data_json, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(order1Payload.id, 'live-cust-sakshi', order1Payload.status, JSON.stringify(order1Payload), 'idem-live-1', dates.currentIso);

  // Multiple payment_intents rows linked to order1 to confirm 1:N join safety (zero revenue multiplication)
  db.prepare(`
    INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json, status, order_id, payment_id, is_simulated, provider_mode, payment_method, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'paid', ?, ?, 1, 'test', 'UPI', ?, ?)
  `).run('order_sim_a1b2c3d4e5f6', 'live-cust-sakshi', 540000, JSON.stringify({ providerMode: 'test' }), order1Payload.id, 'pay_sim_a1b2c3d4e5f6', dates.currentIso, dates.currentIso);
  db.prepare(`
    INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json, status, order_id, payment_id, is_simulated, provider_mode, payment_method, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'attempted', ?, ?, 1, 'test', 'UPI', ?, ?)
  `).run('order_sim_retry_998877', 'live-cust-sakshi', 540000, JSON.stringify({ providerMode: 'test' }), order1Payload.id, null, dates.currentIso, dates.currentIso);

  // Order 2 (previous month): Pending COD placed order with coupon FESTIVE15
  const order2Payload = {
    id: 'VYO-LIVE-0002',
    userId: 'live-cust-rohan',
    customerName: 'Rohan Genuine',
    customerEmail: 'rohan.mehta@customer.in',
    customerPhone: '9822000002',
    items: [
      { productId: products[1].id, name: products[1].name, category: products[1].category, price: 2500, quantity: 1, image: p2Data.primaryImage || '' }
    ],
    subtotal: 2500,
    discount: 0,
    couponCode: 'FESTIVE15',
    couponDiscount: 375,
    total: 2125,
    paymentMethod: 'COD',
    paymentStatus: 'Pending COD',
    status: 'placed',
    date: dates.previousIso,
    createdAt: dates.previousIso
  };
  db.prepare('INSERT INTO orders (id, user_id, status, data_json, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(order2Payload.id, 'live-cust-rohan', order2Payload.status, JSON.stringify(order2Payload), 'idem-live-2', dates.previousIso);

  // Order 3 (current month): Cancelled genuine order (included in recordedRevenue & totalOrders, excluded from active totalRevenue / AOV)
  const order3Payload = {
    id: 'VYO-LIVE-0003',
    userId: 'live-cust-rohan',
    customerName: 'Rohan Genuine',
    customerEmail: 'rohan.mehta@customer.in',
    customerPhone: '9822000002',
    items: [
      { productId: products[0].id, name: products[0].name, category: products[0].category, price: 3000, quantity: 1, image: p1Data.primaryImage || '' }
    ],
    subtotal: 3000,
    discount: 0,
    couponDiscount: 0,
    total: 3000,
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    status: 'cancelled',
    date: dates.currentIso,
    createdAt: dates.currentIso
  };
  db.prepare('INSERT INTO orders (id, user_id, status, data_json, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(order3Payload.id, 'live-cust-rohan', order3Payload.status, JSON.stringify(order3Payload), 'idem-live-3', dates.currentIso);

  // Refunds: 1 settled ('successful') = 1000, 1 unsettled ('initiated') = 400 (must NOT count in completedRefunds)
  db.prepare(`
    INSERT INTO refund_records (id, order_id, user_id, method, status, amount, payment_id, gateway_refund_id, idempotency_key, created_at, updated_at, completed_at)
    VALUES (?, ?, ?, 'razorpay', 'successful', ?, ?, ?, ?, ?, ?, ?)
  `).run('rfnd-live-01', order1Payload.id, 'live-cust-sakshi', 1000, 'pay_sim_a1b2c3d4e5f6', 'rfnd_live_gw_01', 'live-refund-idem-1', dates.currentIso, dates.currentIso, dates.currentIso);
  db.prepare(`
    INSERT INTO refund_records (id, order_id, user_id, method, status, amount, payment_id, gateway_refund_id, idempotency_key, created_at, updated_at, completed_at)
    VALUES (?, ?, ?, 'razorpay', 'initiated', ?, ?, '', ?, ?, ?, NULL)
  `).run('rfnd-live-02', order1Payload.id, 'live-cust-sakshi', 400, 'pay_sim_a1b2c3d4e5f6', 'live-refund-idem-2', dates.currentIso, dates.currentIso);

  // Genuine coupon usages
  db.prepare(`
    INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('cu-live-1', 'ROYAL10', order1Payload.id, 'live-cust-sakshi', 'Sakshi Live', 'sakshi.patil@example.in', 600, 5400, dates.currentIso);
  db.prepare(`
    INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('cu-live-2', 'FESTIVE15', order2Payload.id, 'live-cust-rohan', 'Rohan Genuine', 'rohan.mehta@customer.in', 375, 2125, dates.previousIso);

  // Genuine insight snapshot
  db.prepare(`
    INSERT INTO insight_snapshots (id, granularity, metrics_json, created_by, created_at)
    VALUES (?, 'monthly', ?, ?, ?)
  `).run('snap-live-01', JSON.stringify({ metrics: { allTimeRevenue: 7525 } }), 'admin-owner', dates.currentIso);

  return { productIds: [products[0].id, products[1].id] };
};

const insertDemoDataset = (db, dates, { includeCollidingLiveCustomerOrder = false } = {}) => {
  const products = db.prepare('SELECT id, category, name, price, data_json FROM products ORDER BY id LIMIT 2').all();
  assert.equal(products.length, 2);
  const p1Data = JSON.parse(products[0].data_json);

  // Demo customers
  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, addresses_json, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'customer', ?, '[]', 1, ?, ?)
  `).run('cust-vy-01', 'Aanya Demo', 'aanya.demo@vyora.demo', '9911000001', 'salt:demo1', 'Platinum', dates.currentIso, dates.currentIso);
  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, addresses_json, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'customer', ?, '[]', 1, ?, ?)
  `).run('qa-cust-02', 'QA Tester', 'qa.tester@vyora-staff.example.in', '9911000002', 'salt:demo2', 'Gold', dates.previousIso, dates.previousIso);

  // Demo Order A: marked via _demoSeed metadata AND cust-vy-01 AND VY-2026-*
  const demoOrderA = {
    id: 'VY-2026-9001',
    userId: 'cust-vy-01',
    customerName: 'Aanya Demo',
    customerEmail: 'aanya.demo@vyora.demo',
    customerPhone: '9911000001',
    items: [
      { productId: products[0].id, name: products[0].name, category: products[0].category, price: 10000, quantity: 1, image: p1Data.primaryImage || '' }
    ],
    subtotal: 10000,
    discount: 0,
    couponCode: 'ROYAL10',
    couponDiscount: 1000,
    total: 9000,
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    paymentOrderId: 'order_sim_vy_9001',
    paymentId: 'pay_sim_vy_9001',
    status: 'delivered',
    date: dates.currentIso,
    createdAt: dates.currentIso,
    _demoSeed: { demoSeed: true, dataset: 'vyora_demo_v1' }
  };
  db.prepare('INSERT INTO orders (id, user_id, status, data_json, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(demoOrderA.id, 'cust-vy-01', demoOrderA.status, JSON.stringify(demoOrderA), 'idem-demo-1', dates.currentIso);

  db.prepare(`
    INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json, status, order_id, payment_id, is_simulated, provider_mode, payment_method, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'paid', ?, ?, 1, 'test', 'UPI', ?, ?)
  `).run('order_sim_vy_9001', 'cust-vy-01', 900000, JSON.stringify({ _demoSeed: { demoSeed: true, dataset: 'vyora_demo_v1' } }), demoOrderA.id, 'pay_sim_vy_9001', dates.currentIso, dates.currentIso);

  // Demo Order B: NO VY-2026 prefix, placed by a colliding live userId, identified STRICTLY by _demoSeed metadata + demo payment_intents!
  let demoOrderCount = 1;
  let demoRevenue = 9000;
  let demoCollected = 9000;
  let demoRefunds = 1500;
  let demoCouponDiscount = 1000;
  let demoCouponOrderValue = 9000;
  let demoCouponRedemptions = 1;

  if (includeCollidingLiveCustomerOrder) {
    const demoOrderB = {
      id: 'VYO-COLLIDE-DEMO-01',
      userId: 'live-cust-sakshi',
      customerName: 'Sakshi Live',
      customerEmail: 'sakshi.patil@example.in',
      customerPhone: '9822000001',
      items: [
        { productId: products[1].id, name: products[1].name, category: products[1].category, price: 4500, quantity: 1, image: '' }
      ],
      subtotal: 4500,
      discount: 0,
      couponCode: 'ROYAL10',
      couponDiscount: 500,
      total: 4000,
      paymentMethod: 'Card',
      paymentStatus: 'Paid',
      paymentOrderId: 'order_sim_vy_collide_01',
      paymentId: 'pay_sim_vy_collide_01',
      status: 'delivered',
      date: dates.previousIso,
      createdAt: dates.previousIso,
      _demoSeed: { demoSeed: true, dataset: 'vyora_demo_v1' }
    };
    db.prepare('INSERT INTO orders (id, user_id, status, data_json, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(demoOrderB.id, 'live-cust-sakshi', demoOrderB.status, JSON.stringify(demoOrderB), 'idem-demo-collide-1', dates.previousIso);

    db.prepare(`
      INSERT INTO payment_intents (razorpay_order_id, user_id, amount_paise, data_json, status, order_id, payment_id, is_simulated, provider_mode, payment_method, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'paid', ?, ?, 1, 'test', 'Card', ?, ?)
    `).run('order_sim_vy_collide_01', 'live-cust-sakshi', 400000, JSON.stringify({ _demoSeed: { demoSeed: true, dataset: 'vyora_demo_v1' } }), demoOrderB.id, 'pay_sim_vy_collide_01', dates.previousIso, dates.previousIso);

    db.prepare(`
      INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('cu-vy-2026-collide', 'ROYAL10', demoOrderB.id, 'live-cust-sakshi', 'Sakshi Live', 'sakshi.patil@example.in', 500, 4000, dates.previousIso);

    demoOrderCount += 1;
    demoRevenue += 4000;
    demoCollected += 4000;
    demoCouponDiscount += 500;
    demoCouponOrderValue += 4000;
    demoCouponRedemptions += 1;
  }

  // Settled demo refund
  db.prepare(`
    INSERT INTO refund_records (id, order_id, user_id, method, status, amount, payment_id, gateway_refund_id, idempotency_key, created_at, updated_at, completed_at)
    VALUES (?, ?, ?, 'razorpay', 'manually_completed', ?, ?, ?, ?, ?, ?, ?)
  `).run('REF-2026-0101', demoOrderA.id, 'cust-vy-01', 1500, 'pay_sim_vy_9001', 'rfnd_sim_vy_01', 'vy-refund-idem-1', dates.currentIso, dates.currentIso, dates.currentIso);

  // Demo coupon usage
  db.prepare(`
    INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('cu-vy-2026-01', 'ROYAL10', demoOrderA.id, 'cust-vy-01', 'Aanya Demo', 'aanya.demo@vyora.demo', 1000, 9000, dates.currentIso);

  // Demo insight snapshot
  db.prepare(`
    INSERT INTO insight_snapshots (id, granularity, metrics_json, created_by, created_at)
    VALUES (?, 'monthly', ?, ?, ?)
  `).run('snap-vy-01', JSON.stringify({ _demoSeed: { demoSeed: true, dataset: 'vyora_demo_v1' }, metrics: { allTimeRevenue: demoRevenue } }), 'staff-vy-admin', dates.currentIso);

  return {
    demoOrderCount,
    demoRevenue,
    demoCollected,
    demoRefunds,
    demoNetCollected: demoCollected - demoRefunds,
    demoCouponDiscount,
    demoCouponOrderValue,
    demoCouponRedemptions
  };
};

test('Classification helpers cleanly separate _demoSeed & demo accounts from Razorpay TEST-mode genuine orders', async () => {
  const {
    isDemoOrderRecord,
    isDemoRefundRecord,
    isDemoCouponUsageRecord,
    isDemoInsightSnapshotRecord,
    isDemoUserRecord
  } = await import('../src/lib/financial-classification.ts');

  assert.equal(isDemoUserRecord({ id: 'live-cust-sakshi', email: 'sakshi.patil@example.in' }), false);
  assert.equal(isDemoUserRecord({ id: 'cust-vy-01', email: 'sakshi.patil@example.in' }), true);
  assert.equal(isDemoUserRecord({ id: 'usr-123', email: 'staff@vyora-staff.example.in' }), true);

  // Genuine Razorpay TEST-mode order owned by live @example.in user stays GENUINE
  assert.equal(
    isDemoOrderRecord({
      order: {
        id: 'VYO-LIVE-123',
        paymentOrderId: 'order_sim_a1b2c3d4',
        paymentId: 'pay_sim_a1b2c3d4'
      },
      userId: 'live-cust-sakshi',
      userEmail: 'sakshi.patil@example.in',
      demoPaymentIntentOrderIds: new Set(['VY-2026-9001']),
      demoUserIds: new Set(['cust-vy-01'])
    }),
    false
  );

  // _demoSeed marker classifies order as DEMO even if ID/user look live
  assert.equal(
    isDemoOrderRecord({
      order: {
        id: 'VYO-999',
        _demoSeed: { demoSeed: true, dataset: 'vyora_demo_v1' }
      },
      userId: 'live-cust-sakshi',
      userEmail: 'sakshi.patil@example.in'
    }),
    true
  );

  // Demo payment_intent reference classifies order as DEMO
  assert.equal(
    isDemoOrderRecord({
      order: { id: 'VYO-LINKED-DEMO' },
      userId: 'live-cust-sakshi',
      demoPaymentIntentOrderIds: new Set(['VYO-LINKED-DEMO'])
    }),
    true
  );

  assert.equal(
    isDemoRefundRecord(
      { id: 'rfnd-1', order_id: 'VYO-LINKED-DEMO', user_id: 'live-cust-sakshi' },
      { demoOrderIds: new Set(['VYO-LINKED-DEMO']), demoUserIds: new Set() }
    ),
    true
  );
  assert.equal(
    isDemoRefundRecord(
      { id: 'rfnd-live', order_id: 'VYO-LIVE-123', user_id: 'live-cust-sakshi', payment_id: 'pay_sim_a1b2c3d4' },
      { demoOrderIds: new Set(['VYO-LINKED-DEMO']), demoUserIds: new Set() }
    ),
    false
  );

  assert.equal(
    isDemoCouponUsageRecord(
      { id: 'cu-live-1', order_id: 'VYO-LIVE-123', user_id: 'live-cust-sakshi', customer_email: 'sakshi.patil@example.in' },
      { demoOrderIds: new Set(['VY-2026-9001']), demoUserIds: new Set(['cust-vy-01']) }
    ),
    false
  );
  assert.equal(
    isDemoCouponUsageRecord(
      { id: 'cu-99', order_id: 'VYO-LINKED-DEMO', user_id: 'live-cust-sakshi', customer_email: 'sakshi.patil@example.in' },
      { demoOrderIds: new Set(['VYO-LINKED-DEMO']), demoUserIds: new Set(['cust-vy-01']) }
    ),
    true
  );

  assert.equal(isDemoInsightSnapshotRecord({ id: 'snap-live-1', createdBy: 'admin-1', metrics: {} }), false);
  assert.equal(isDemoInsightSnapshotRecord({ id: 'snap-vy-1', createdBy: 'admin-1', metrics: {} }), true);
  assert.equal(isDemoInsightSnapshotRecord({ id: 'snap-2', createdBy: 'staff-vy-1', metrics: {} }), true);
});

const fetchAllFiveEndpoints = async (baseUrl, token, origin) => {
  const [summary, analytics, overview, insights, campaigns] = await Promise.all([
    apiCall(baseUrl, '/admin/summary', { token, origin }),
    apiCall(baseUrl, '/admin/analytics?range=all&granularity=monthly', { token, origin }),
    apiCall(baseUrl, '/admin/overview', { token, origin }),
    apiCall(baseUrl, '/admin/insights', { token, origin }),
    apiCall(baseUrl, '/admin/campaign-performance', { token, origin })
  ]);
  for (const res of [summary, analytics, overview, insights, campaigns]) {
    assert.equal(res.status, 200, `Expected 200 from admin endpoint, got ${res.status}: ${JSON.stringify(res.payload)}`);
    assert.equal(res.payload.dataScope, 'all_records');
    assert.ok(res.payload.genuineMetrics, 'Expected genuineMetrics partition on financial endpoint');
    assert.ok(res.payload.demoMetrics, 'Expected demoMetrics partition on financial endpoint');
  }
  return {
    summary: summary.payload,
    analytics: analytics.payload,
    overview: overview.payload,
    insights: insights.payload,
    campaigns: campaigns.payload
  };
};

test('All-records Admin endpoints accurately surface combined database records while preserving genuineMetrics, demoMetrics, and test-payment summary', async () => {
  const adminEmail = 'finance.owner@vyora.invalid';
  const adminPassword = 'FinanceOwner!Pass#2026';
  const dates = buildDynamicDates();

  const genuineDbPath = join(tmpdir(), `vyora-fin-genuine-${process.pid}-${Date.now()}.sqlite`);
  const demoDbPath = join(tmpdir(), `vyora-fin-demo-${process.pid}-${Date.now()}.sqlite`);
  const mixedDbPath = join(tmpdir(), `vyora-fin-mixed-${process.pid}-${Date.now()}.sqlite`);

  let genuineBaseline;

  // 1. GENUINE-ONLY DATASET
  try {
    initIsolatedDb(genuineDbPath, adminEmail, adminPassword);
    const db = new DatabaseSync(genuineDbPath);
    insertGenuineDataset(db, dates);
    db.close();

    const server = await startServer({ name: 'genuine', dbPath: genuineDbPath, adminEmail, adminPassword });
    try {
      const loginRes = await apiCall(server.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: adminEmail, password: adminPassword }
      });
      assert.equal(loginRes.status, 200);
      const token = loginRes.payload.sessionToken;

      const data = await fetchAllFiveEndpoints(server.baseUrl, token, server.origin);
      genuineBaseline = data;

      // Genuine order1 = 5400 (delivered, Partially Refunded -> simulated Razorpay TEST-mode collected), order2 = 2125 (placed, Pending COD), order3 = 3000 (cancelled)
      // Active revenue = 5400 + 2125 = 7525; Recorded revenue = 10525; AOV = round(7525 / 2) = 3763
      assert.equal(data.summary.customers, 2);
      assert.equal(data.summary.orders, 3);
      assert.equal(data.summary.revenue, 10525);
      assert.equal(data.summary.demoMetrics.customers, 0);
      assert.equal(data.summary.demoMetrics.orders, 0);
      assert.equal(data.summary.demoMetrics.revenue, 0);

      assert.equal(data.analytics.kpis.totalRevenue, 7525);
      assert.equal(data.analytics.kpis.recordedRevenue, 10525);
      assert.equal(data.analytics.kpis.collectedRevenue, 5400);
      assert.equal(data.analytics.kpis.pendingPayments, 2125);
      assert.equal(data.analytics.kpis.completedRefunds, 1000);
      assert.equal(data.analytics.kpis.netCollectedRevenue, 4400);
      assert.equal(data.analytics.kpis.avgOrderValue, 3763);
      assert.equal(data.analytics.kpis.totalOrders, 3);
      assert.equal(data.analytics.kpis.totalCustomers, 2);
      assert.deepEqual(data.analytics.paymentSummary, {
        simulatedOrders: 1,
        simulatedRevenue: 5400,
        liveOrders: 1,
        liveRevenue: 2125
      });
      assert.equal(data.analytics.demoMetrics.kpis.totalRevenue, 0);
      assert.equal(data.analytics.demoMetrics.kpis.totalOrders, 0);

      assert.equal(data.overview.stats.revenue, 7525);
      assert.equal(data.overview.stats.orders, 3);
      assert.equal(data.overview.stats.customers, 2);
      assert.equal(data.overview.stats.pending, 1);
      assert.equal(data.overview.demoMetrics.stats.revenue, 0);

      const sakshiOverview = data.overview.customers.find((c) => c.id === 'live-cust-sakshi');
      assert.ok(sakshiOverview);
      assert.equal(sakshiOverview.orders, 1);
      assert.equal(sakshiOverview.spend, 4400); // 5400 - 1000 settled refund

      assert.equal(data.insights.insights.metrics.allTimeRevenue, 7525);
      assert.equal(data.insights.insights.metrics.allTimeOrders, 3);
      assert.equal(data.insights.insights.metrics.averageOrderValue, 3762.5);
      assert.equal(data.insights.insights.forecast.length, 3);
      assert.equal(data.insights.snapshots.length, 1);
      assert.equal(data.insights.demoMetrics.insights.metrics.allTimeRevenue, 0);
      assert.equal(data.insights.demoMetrics.snapshots.length, 0);

      assert.equal(data.campaigns.summary.redemptions, 2);
      assert.equal(data.campaigns.summary.discountGiven, 975);
      assert.equal(data.campaigns.summary.attributedOrderValue, 7525);
      assert.equal(data.campaigns.summary.customers, 2);
      assert.equal(data.campaigns.demoMetrics.summary.redemptions, 0);

      // Snapshot creation stores all-records metrics
      const snapPost = await apiCall(server.baseUrl, '/admin/insights/snapshots', {
        method: 'POST',
        token,
        origin: server.origin,
        body: { granularity: 'monthly' }
      });
      assert.equal(snapPost.status, 201);
      assert.equal(snapPost.payload.snapshot.metrics.metrics.allTimeRevenue, 7525);
    } finally {
      await server.stop();
    }
  } finally {
    await cleanupSqliteFiles(genuineDbPath);
  }

  // 2. DEMO-ONLY DATASET
  try {
    initIsolatedDb(demoDbPath, adminEmail, adminPassword);
    const db = new DatabaseSync(demoDbPath);
    const expectedDemo = insertDemoDataset(db, dates, { includeCollidingLiveCustomerOrder: false });
    db.close();

    const server = await startServer({ name: 'demo-only', dbPath: demoDbPath, adminEmail, adminPassword });
    try {
      const loginRes = await apiCall(server.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: adminEmail, password: adminPassword }
      });
      assert.equal(loginRes.status, 200);
      const token = loginRes.payload.sessionToken;

      const data = await fetchAllFiveEndpoints(server.baseUrl, token, server.origin);

      // Top-level all_records views populate cleanly with existing database records (no empty 0 dashboard)
      assert.equal(data.summary.customers, 2);
      assert.equal(data.summary.orders, expectedDemo.demoOrderCount);
      assert.equal(data.summary.revenue, expectedDemo.demoRevenue);
      assert.equal(data.analytics.kpis.totalRevenue, expectedDemo.demoRevenue);
      assert.equal(data.analytics.kpis.completedRefunds, expectedDemo.demoRefunds);
      assert.equal(data.analytics.kpis.netCollectedRevenue, expectedDemo.demoNetCollected);
      assert.equal(data.analytics.kpis.totalOrders, expectedDemo.demoOrderCount);
      assert.equal(data.analytics.kpis.avgOrderValue, expectedDemo.demoRevenue);
      assert.ok(data.analytics.categorySales.length > 0);
      assert.deepEqual(data.analytics.paymentSummary, {
        simulatedOrders: 1,
        simulatedRevenue: expectedDemo.demoRevenue,
        liveOrders: 0,
        liveRevenue: 0
      });
      assert.equal(data.overview.stats.revenue, expectedDemo.demoRevenue);
      assert.equal(data.overview.customers.length, 2);
      assert.equal(data.insights.insights.metrics.allTimeRevenue, expectedDemo.demoRevenue);
      assert.equal(data.insights.snapshots.length, 1);
      assert.equal(data.campaigns.summary.redemptions, expectedDemo.demoCouponRedemptions);
      assert.ok(data.campaigns.campaigns.length > 0);

      // Genuine telemetry partition remains 0 / empty when only demo data exists
      assert.equal(data.summary.genuineMetrics.customers, 0);
      assert.equal(data.summary.genuineMetrics.orders, 0);
      assert.equal(data.summary.genuineMetrics.revenue, 0);
      assert.equal(data.analytics.genuineMetrics.kpis.totalRevenue, 0);
      assert.equal(data.analytics.genuineMetrics.kpis.totalOrders, 0);
      assert.equal(data.overview.genuineMetrics.stats.revenue, 0);
      assert.equal(data.insights.genuineMetrics.insights.metrics.allTimeRevenue, 0);
      assert.equal(data.insights.genuineMetrics.snapshots.length, 0);
      assert.equal(data.campaigns.genuineMetrics.summary.redemptions, 0);

      // Demo metrics partition captures the full demo dataset
      assert.equal(data.summary.demoMetrics.customers, 2);
      assert.equal(data.summary.demoMetrics.orders, expectedDemo.demoOrderCount);
      assert.equal(data.summary.demoMetrics.revenue, expectedDemo.demoRevenue);
      assert.equal(data.analytics.demoMetrics.kpis.totalRevenue, expectedDemo.demoRevenue);
      assert.equal(data.analytics.demoMetrics.kpis.completedRefunds, expectedDemo.demoRefunds);
      assert.equal(data.analytics.demoMetrics.kpis.netCollectedRevenue, expectedDemo.demoNetCollected);
      assert.equal(data.overview.demoMetrics.stats.revenue, expectedDemo.demoRevenue);
      assert.equal(data.insights.demoMetrics.insights.metrics.allTimeRevenue, expectedDemo.demoRevenue);
      assert.equal(data.insights.demoMetrics.snapshots.length, 1);
      assert.equal(data.campaigns.demoMetrics.summary.redemptions, expectedDemo.demoCouponRedemptions);
      assert.equal(data.campaigns.demoMetrics.summary.discountGiven, expectedDemo.demoCouponDiscount);
    } finally {
      await server.stop();
    }
  } finally {
    await cleanupSqliteFiles(demoDbPath);
  }

  // 3. MIXED GENUINE + DEMO DATASET (including shared customer ID, shared product, shared coupon code ROYAL10, and multi-row payment_intents)
  try {
    initIsolatedDb(mixedDbPath, adminEmail, adminPassword);
    const db = new DatabaseSync(mixedDbPath);
    insertGenuineDataset(db, dates);
    const expectedDemo = insertDemoDataset(db, dates, { includeCollidingLiveCustomerOrder: true });
    db.close();

    const server = await startServer({ name: 'mixed', dbPath: mixedDbPath, adminEmail, adminPassword });
    try {
      const loginRes = await apiCall(server.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: adminEmail, password: adminPassword }
      });
      assert.equal(loginRes.status, 200);
      const token = loginRes.payload.sessionToken;

      const mixed = await fetchAllFiveEndpoints(server.baseUrl, token, server.origin);

      // Top-level all_records views reflect exact combined database totals without double counting payment_intents
      assert.equal(mixed.summary.customers, 4);
      assert.equal(mixed.summary.orders, 3 + expectedDemo.demoOrderCount);
      assert.equal(mixed.summary.revenue, 10525 + expectedDemo.demoRevenue);

      assert.equal(mixed.analytics.kpis.totalRevenue, 7525 + expectedDemo.demoRevenue);
      assert.equal(mixed.analytics.kpis.recordedRevenue, 10525 + expectedDemo.demoRevenue);
      assert.equal(mixed.analytics.kpis.collectedRevenue, 5400 + expectedDemo.demoCollected);
      assert.equal(mixed.analytics.kpis.pendingPayments, 2125);
      assert.equal(mixed.analytics.kpis.completedRefunds, 1000 + expectedDemo.demoRefunds);
      assert.equal(mixed.analytics.kpis.netCollectedRevenue, (5400 + expectedDemo.demoCollected) - (1000 + expectedDemo.demoRefunds));
      assert.equal(mixed.analytics.kpis.totalOrders, 3 + expectedDemo.demoOrderCount);
      assert.equal(mixed.analytics.kpis.totalCustomers, 4);
      assert.deepEqual(mixed.analytics.paymentSummary, {
        simulatedOrders: 3,
        simulatedRevenue: 5400 + expectedDemo.demoRevenue,
        liveOrders: 1,
        liveRevenue: 2125
      });

      assert.equal(mixed.overview.stats.revenue, 7525 + expectedDemo.demoRevenue);
      assert.equal(mixed.overview.stats.orders, 3 + expectedDemo.demoOrderCount);
      assert.equal(mixed.overview.stats.customers, 4);
      assert.equal(mixed.insights.insights.metrics.allTimeRevenue, 7525 + expectedDemo.demoRevenue);
      assert.equal(mixed.insights.insights.metrics.allTimeOrders, 3 + expectedDemo.demoOrderCount);
      assert.equal(mixed.insights.snapshots.length, 2);
      assert.equal(mixed.campaigns.summary.redemptions, 2 + expectedDemo.demoCouponRedemptions);
      assert.equal(mixed.campaigns.summary.discountGiven, 975 + expectedDemo.demoCouponDiscount);
      assert.equal(mixed.campaigns.summary.attributedOrderValue, 7525 + expectedDemo.demoCouponOrderValue);

      // Every genuineMetrics partition in the mixed dataset must still match genuineBaseline EXACTLY (to the rupee and exact unit count)
      assert.equal(mixed.summary.genuineMetrics.customers, genuineBaseline.summary.customers);
      assert.equal(mixed.summary.genuineMetrics.orders, genuineBaseline.summary.orders);
      assert.equal(mixed.summary.genuineMetrics.revenue, genuineBaseline.summary.revenue);
      assert.deepEqual(
        mixed.analytics.genuineMetrics.recentOrders.map((o) => o.id),
        genuineBaseline.analytics.recentOrders.map((o) => o.id)
      );

      assert.deepEqual(mixed.analytics.genuineMetrics.kpis, genuineBaseline.analytics.kpis);
      assert.deepEqual(mixed.analytics.genuineMetrics.categorySales, genuineBaseline.analytics.categorySales);
      assert.deepEqual(mixed.analytics.genuineMetrics.bestSellers, genuineBaseline.analytics.bestSellers);
      assert.deepEqual(mixed.analytics.genuineMetrics.revenueSeries, genuineBaseline.analytics.revenueSeries);
      assert.deepEqual(mixed.analytics.genuineMetrics.recentCustomers, genuineBaseline.analytics.recentCustomers);

      assert.deepEqual(mixed.overview.genuineMetrics.stats, genuineBaseline.overview.genuineMetrics.stats);
      assert.equal(mixed.overview.genuineMetrics.stats.revenue, genuineBaseline.overview.stats.revenue);
      assert.equal(mixed.overview.genuineMetrics.stats.orders, genuineBaseline.overview.stats.orders);
      assert.equal(mixed.overview.genuineMetrics.stats.customers, genuineBaseline.overview.stats.customers);
      assert.equal(mixed.overview.genuineMetrics.stats.pending, genuineBaseline.overview.stats.pending);
      assert.deepEqual(mixed.overview.genuineMetrics.monthlySales, genuineBaseline.overview.monthlySales);
      assert.deepEqual(mixed.overview.genuineMetrics.customers, genuineBaseline.overview.customers);

      assert.deepEqual(mixed.insights.genuineMetrics.insights.metrics, genuineBaseline.insights.insights.metrics);
      assert.deepEqual(mixed.insights.genuineMetrics.insights.monthly, genuineBaseline.insights.insights.monthly);
      assert.deepEqual(mixed.insights.genuineMetrics.insights.forecast, genuineBaseline.insights.insights.forecast);
      assert.deepEqual(
        mixed.insights.genuineMetrics.snapshots.map((s) => s.id),
        genuineBaseline.insights.snapshots.map((s) => s.id)
      );

      assert.deepEqual(mixed.campaigns.genuineMetrics.summary, genuineBaseline.campaigns.summary);
      assert.deepEqual(mixed.campaigns.genuineMetrics.campaigns, genuineBaseline.campaigns.campaigns);

      // Simultaneously, demoMetrics captures both VY-2026-9001 and VYO-COLLIDE-DEMO-01 without polluting genuine stats
      assert.equal(mixed.analytics.demoMetrics.kpis.totalRevenue, expectedDemo.demoRevenue);
      assert.equal(mixed.analytics.demoMetrics.kpis.totalOrders, expectedDemo.demoOrderCount);
      assert.equal(mixed.analytics.demoMetrics.kpis.completedRefunds, expectedDemo.demoRefunds);
      assert.equal(mixed.analytics.demoMetrics.kpis.netCollectedRevenue, expectedDemo.demoNetCollected);
      assert.equal(mixed.overview.demoMetrics.stats.revenue, expectedDemo.demoRevenue);
      assert.equal(mixed.insights.demoMetrics.insights.metrics.allTimeRevenue, expectedDemo.demoRevenue);
      assert.equal(mixed.campaigns.demoMetrics.summary.redemptions, expectedDemo.demoCouponRedemptions);
      assert.equal(mixed.campaigns.demoMetrics.summary.discountGiven, expectedDemo.demoCouponDiscount);
      assert.equal(mixed.campaigns.demoMetrics.summary.attributedOrderValue, expectedDemo.demoCouponOrderValue);

      // Explicit monthly series verification: genuine currentMonth vs previousMonth revenue preserved inside genuineMetrics
      const currentMonthPoint = mixed.insights.genuineMetrics.insights.monthly.find((m) => m.month === dates.currentMonthKey);
      const previousMonthPoint = mixed.insights.genuineMetrics.insights.monthly.find((m) => m.month === dates.previousMonthKey);
      assert.equal(currentMonthPoint?.revenue, 5400);
      assert.equal(previousMonthPoint?.revenue, 2125);
    } finally {
      await server.stop();
    }
  } finally {
    await cleanupSqliteFiles(mixedDbPath);
  }
});
