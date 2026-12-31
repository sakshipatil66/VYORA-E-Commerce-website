import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');

const removeSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const createLoopbackGateway = async () => {
  const emails = [];
  const whatsapp = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const body = bodyText ? JSON.parse(bodyText) : {};
    const send = (statusCode, payload) => {
      res.writeHead(statusCode, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    if (req.url === '/capture/email') {
      emails.push({ body, at: Date.now() });
      return send(200, { accepted: true });
    }
    if (req.url === '/capture/whatsapp') {
      whatsapp.push({ body, at: Date.now() });
      return send(200, { messages: [{ id: `wamid.safety.${whatsapp.length}` }] });
    }
    return send(404, { error: 'Unexpected capture route' });
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    emails,
    whatsapp,
    emailUrl: `http://127.0.0.1:${address.port}/capture/email`,
    whatsappUrl: `http://127.0.0.1:${address.port}/capture/whatsapp`,
    close: () => new Promise((resolveClose) => server.close(() => resolveClose()))
  };
};

const spawnIsolatedServer = async ({ dbPath, preloadPath, port, gateway, extraEnv = {} }) => {
  let logs = '';
  const childEnv = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' '),
    NODE_ENV: 'test',
    VYORA_TEST_MODE: '1',
    VYORA_TEST_EMAIL_CAPTURE_URL: gateway.emailUrl,
    VYORA_TEST_WHATSAPP_API_URL: gateway.whatsappUrl,
    VYORA_TEST_NOTIFICATION_POLL_MS: '40',
    VYORA_TEST_NOTIFICATION_RETRY_BASE_MS: '50',
    WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
    DATABASE_PATH: dbPath,
    ADMIN_EMAIL: 'worker-safety-admin@vyora.invalid',
    PORT: String(port),
    API_PORT: String(port),
    ...extraEnv
  };
  for (const [key, value] of Object.entries(extraEnv)) {
    if (value === undefined) delete childEnv[key];
  }
  const child = spawn(
    process.execPath,
    [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'],
    {
      cwd: projectRoot,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );
  child.stdout.setEncoding('utf8').on('data', (chunk) => { logs += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { logs += chunk; });

  const baseUrl = `http://127.0.0.1:${port}/api`;
  let ready = false;
  let readyAt = 0;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (child.exitCode !== null) break;
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) {
        const health = await res.json();
        if (health.testMode === true && health.database?.status === 'connected') {
          ready = true;
          readyAt = Date.now();
          break;
        }
      }
    } catch {
      // waiting for server listen
    }
    await delay(100);
  }
  assert.ok(ready, `Isolated server failed to start:\n${logs}`);
  return {
    child,
    baseUrl,
    readyAt,
    getLogs: () => logs
  };
};

const stopServerCleanly = async (child) => {
  if (!child || child.exitCode !== null) return { exitCode: child?.exitCode ?? null, elapsedMs: 0 };
  const startedAt = Date.now();
  child.kill('SIGTERM');
  const exitCode = await Promise.race([
    new Promise((resolveExit) => child.once('exit', (code) => resolveExit(code))),
    delay(4500).then(() => null)
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
  return { exitCode, elapsedMs: Date.now() - startedAt };
};

const apiCall = async (baseUrl, path, { token, method = 'GET', body } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { status: res.status, payload: await res.json() };
};

const snapshotDelivery = (dbPath, id) => {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 3000');
  const row = db.prepare('SELECT * FROM notification_deliveries WHERE id = ?').get(id);
  db.close();
  return row ? { ...row } : null;
};

const waitForDelivery = async (dbPath, id, predicate, timeoutMs = 4500) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const row = snapshotDelivery(dbPath, id);
    if (row && predicate(row)) return row;
    await delay(40);
  }
  const finalRow = snapshotDelivery(dbPath, id);
  throw new Error(`Timed out waiting for delivery ${id}. Last row: ${JSON.stringify(finalRow)}`);
};

const insertDeliveryRow = (dbPath, row) => {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 3000');
  const now = row.updatedAt || '2026-01-01T00:00:00.000Z';
  db.prepare(`
    INSERT INTO notification_deliveries (
      id, event_key, event_type, entity_type, entity_id, order_id, return_id, refund_amount,
      recipient_user_id, audience, channel, status, provider_message_id, attempt_count,
      next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
      last_error, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '', NULL, ?, 'customer', ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row.id,
    row.eventKey || `evt-${row.id}`,
    row.eventType || 'order_confirmed',
    row.entityType || 'order',
    row.entityId || 'ORD-SAFETY-1',
    row.orderId || 'ORD-SAFETY-1',
    row.recipientUserId,
    row.channel,
    row.status,
    row.attemptCount ?? 0,
    row.nextRetryAt ?? '',
    row.retryEligible ?? 0,
    row.claimToken ?? '',
    row.claimedUntil ?? '',
    row.dispatchStarted ?? 0,
    row.lastError ?? '',
    now,
    now
  );
  db.close();
};

test('Phase 5.4: disabled worker performs zero updates/dispatches, preserves queue & manual retry, and re-enables after delay', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `worker-safety-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-worker-safety-${process.pid}.cjs`);
  const port = 43000 + Math.floor(Math.random() * 10000);
  const gateway = await createLoopbackGateway();
  let running = null;

  try {
    writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

    // Step 1: Boot with NOTIFICATION_WORKER_ENABLED omitted (default MUST be disabled)
    running = await spawnIsolatedServer({
      dbPath,
      preloadPath,
      port,
      gateway,
      extraEnv: {
        NOTIFICATION_WORKER_ENABLED: undefined
      }
    });
    assert.match(
      running.getLogs(),
      /Background retry worker disabled/i,
      'Server must explicitly disable background notification worker when flag is unset'
    );

    const adminSignup = await apiCall(running.baseUrl, '/auth/signup', {
      method: 'POST',
      body: { name: 'Safety Admin', email: 'worker-safety-admin@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(adminSignup.status, 201);
    const adminToken = adminSignup.payload.sessionToken;

    const customerSignup = await apiCall(running.baseUrl, '/auth/signup', {
      method: 'POST',
      body: { name: 'Safety Patron', email: 'safety-patron@vyora.invalid', phone: '9876543211', password: 'QA-only-password-123!' }
    });
    assert.equal(customerSignup.status, 201);
    const customerId = customerSignup.payload.user.id;
    assert.equal(
      (await apiCall(running.baseUrl, '/auth/whatsapp-consent', {
        token: customerSignup.payload.sessionToken,
        method: 'PUT',
        body: { optIn: true }
      })).status,
      200
    );
    assert.equal(
      (await apiCall(running.baseUrl, '/admin/notification-settings', {
        token: adminToken,
        method: 'PUT',
        body: { settings: { emailEnabled: true, whatsappEnabled: true, events: {} } }
      })).status,
      200
    );

    // Wait briefly and verify signup welcome email stayed queued with ZERO outbound requests
    await delay(250);
    assert.equal(gateway.emails.length, 0, 'Disabled worker must not dispatch signup welcome email');
    assert.equal(gateway.whatsapp.length, 0, 'Disabled worker must not dispatch WhatsApp');

    const beforeStopDb = new DatabaseSync(dbPath);
    const welcomeRow = beforeStopDb
      .prepare("SELECT id, status FROM notification_deliveries WHERE recipient_user_id = ? AND event_type = 'account_welcome'")
      .get(customerId);
    beforeStopDb.close();
    assert.ok(welcomeRow && welcomeRow.status === 'queued', 'Enqueued welcome notification must remain queued while disabled');

    // Stop server, seed queued/stale/failed rows + UPDATE audit trigger, restart with explicit NOTIFICATION_WORKER_ENABLED=false
    await stopServerCleanly(running.child);
    running = null;

    const pastIso = '2025-01-01T00:00:00.000Z';
    insertDeliveryRow(dbPath, {
      id: 'deliv-safe-email-q',
      recipientUserId: customerId,
      channel: 'email',
      status: 'queued'
    });
    insertDeliveryRow(dbPath, {
      id: 'deliv-safe-wa-q',
      recipientUserId: customerId,
      channel: 'whatsapp',
      status: 'queued'
    });
    insertDeliveryRow(dbPath, {
      id: 'deliv-safe-stale-mid',
      recipientUserId: customerId,
      channel: 'email',
      status: 'queued',
      attemptCount: 1,
      claimToken: 'stale-mid-token',
      claimedUntil: pastIso,
      dispatchStarted: 1
    });
    insertDeliveryRow(dbPath, {
      id: 'deliv-safe-stale-exh',
      recipientUserId: customerId,
      channel: 'email',
      status: 'queued',
      attemptCount: 5,
      claimToken: 'stale-exh-token',
      claimedUntil: pastIso,
      dispatchStarted: 0
    });
    insertDeliveryRow(dbPath, {
      id: 'deliv-safe-manual-failed',
      recipientUserId: customerId,
      channel: 'email',
      status: 'failed',
      attemptCount: 1,
      retryEligible: 0,
      lastError: 'Simulated prior failure'
    });

    const baselineSnapshots = Object.fromEntries(
      ['deliv-safe-email-q', 'deliv-safe-wa-q', 'deliv-safe-stale-mid', 'deliv-safe-stale-exh', welcomeRow.id].map((id) => [
        id,
        snapshotDelivery(dbPath, id)
      ])
    );

    {
      const db = new DatabaseSync(dbPath);
      db.exec(`
        CREATE TABLE _qa_notification_updates (id TEXT, old_status TEXT, new_status TEXT);
        CREATE TRIGGER _qa_trg_notification_update
        AFTER UPDATE ON notification_deliveries
        BEGIN
          INSERT INTO _qa_notification_updates (id, old_status, new_status) VALUES (NEW.id, OLD.status, NEW.status);
        END;
      `);
      db.close();
    }

    // Step 2: Explicit NOTIFICATION_WORKER_ENABLED=false across startup + multiple poll intervals
    running = await spawnIsolatedServer({
      dbPath,
      preloadPath,
      port,
      gateway,
      extraEnv: {
        NOTIFICATION_WORKER_ENABLED: 'false'
      }
    });
    assert.match(running.getLogs(), /Background retry worker disabled/i);

    await delay(350);

    // Verify zero UPDATE queries fired on notification_deliveries and zero outbound HTTP calls occurred
    {
      const db = new DatabaseSync(dbPath);
      const updateAudit = db.prepare('SELECT * FROM _qa_notification_updates').all();
      db.close();
      assert.equal(
        updateAudit.length,
        0,
        `Disabled worker must execute zero UPDATE queries on notification_deliveries; saw ${JSON.stringify(updateAudit)}`
      );
    }
    assert.equal(gateway.emails.length, 0, 'Disabled worker must make zero email HTTP requests');
    assert.equal(gateway.whatsapp.length, 0, 'Disabled worker must make zero WhatsApp HTTP requests');

    for (const [id, expected] of Object.entries(baselineSnapshots)) {
      assert.deepEqual(snapshotDelivery(dbPath, id), expected, `Row ${id} must remain untouched while disabled`);
    }

    // Step 3: Trigger a new enqueue while disabled -> stays queued, zero UPDATE queries, zero outbound requests
    const secondSignup = await apiCall(running.baseUrl, '/auth/signup', {
      method: 'POST',
      body: { name: 'Queued Patron', email: 'queued-patron@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(secondSignup.status, 201);
    await delay(250);
    {
      const db = new DatabaseSync(dbPath);
      const updateAudit = db.prepare('SELECT * FROM _qa_notification_updates').all();
      db.close();
      assert.equal(updateAudit.length, 0, 'Enqueue while disabled must not update notification_deliveries');
    }
    assert.equal(gateway.emails.length, 0);

    // Step 4: Admin queue inspection works cleanly while disabled
    const queueRes = await apiCall(running.baseUrl, '/admin/notification-deliveries?limit=50', { token: adminToken });
    assert.equal(queueRes.status, 200);
    assert.ok(queueRes.payload.deliveries.some((d) => d.id === 'deliv-safe-email-q' && d.status === 'queued'));
    assert.ok(queueRes.payload.deliveries.some((d) => d.id === 'deliv-safe-wa-q' && d.status === 'queued'));

    // Step 5: Remove idle-UPDATE trigger and confirm explicit manual retry STILL works while background worker is disabled
    {
      const db = new DatabaseSync(dbPath);
      db.exec('DROP TRIGGER _qa_trg_notification_update; DROP TABLE _qa_notification_updates;');
      db.close();
    }
    const manualRetryRes = await apiCall(
      running.baseUrl,
      '/admin/notification-deliveries/deliv-safe-manual-failed/retry',
      { token: adminToken, method: 'POST', body: {} }
    );
    assert.equal(manualRetryRes.status, 202, JSON.stringify(manualRetryRes.payload));
    const retriedRow = await waitForDelivery(dbPath, 'deliv-safe-manual-failed', (r) => r.status === 'sent');
    assert.equal(retriedRow.attempt_count, 2);
    assert.equal(gateway.emails.length, 1, 'Explicit admin manual retry must still deliver when background worker is disabled');

    // Confirm all OTHER queued & stale rows remain completely untouched after manual retry
    await delay(250);
    for (const [id, expected] of Object.entries(baselineSnapshots)) {
      assert.deepEqual(snapshotDelivery(dbPath, id), expected, `Manual retry must not disturb unrelated row ${id}`);
    }

    await stopServerCleanly(running.child);
    running = null;

    // Step 6: Re-enable worker with NOTIFICATION_WORKER_START_DELAY_MS=1500
    gateway.emails.length = 0;
    gateway.whatsapp.length = 0;
    running = await spawnIsolatedServer({
      dbPath,
      preloadPath,
      port,
      gateway,
      extraEnv: {
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '1500'
      }
    });
    assert.match(running.getLogs(), /Background retry worker enabled \(startDelayMs=1500,/);

    // Strictly inside the 1500ms delay window: zero claims, zero outbound sends
    await delay(700);
    assert.equal(gateway.emails.length, 0, 'Worker must NOT dispatch email before start delay expires');
    assert.equal(gateway.whatsapp.length, 0, 'Worker must NOT dispatch WhatsApp before start delay expires');
    for (const [id, expected] of Object.entries(baselineSnapshots)) {
      assert.deepEqual(snapshotDelivery(dbPath, id), expected, `Row ${id} must remain untouched during start delay window`);
    }

    // After the 1500ms delay expires: queued rows process & stale leases recover normally
    assert.equal((await waitForDelivery(dbPath, 'deliv-safe-email-q', (r) => r.status === 'sent', 4500)).status, 'sent');
    assert.equal((await waitForDelivery(dbPath, 'deliv-safe-wa-q', (r) => r.status === 'sent', 4500)).status, 'sent');
    assert.equal((await waitForDelivery(dbPath, welcomeRow.id, (r) => r.status === 'sent', 4500)).status, 'sent');
    assert.equal((await waitForDelivery(dbPath, 'deliv-safe-stale-mid', (r) => r.status === 'unconfirmed', 4500)).retry_eligible, 0);
    assert.equal((await waitForDelivery(dbPath, 'deliv-safe-stale-exh', (r) => r.status === 'failed', 4500)).retry_eligible, 0);
    assert.ok(gateway.emails.length >= 2, 'Eligible queued email rows must deliver once worker is re-enabled');
    assert.ok(gateway.whatsapp.length >= 1, 'Eligible queued WhatsApp rows must deliver once worker is re-enabled');

    const shutdownResult = await stopServerCleanly(running.child);
    running = null;
    assert.equal(shutdownResult.exitCode, 0, 'Enabled worker must shut down cleanly on SIGTERM');
  } finally {
    if (running?.child) await stopServerCleanly(running.child);
    await gateway.close();
    removeSqliteFiles(dbPath);
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});

test('Phase 5.4: shutdown clears pending start-delay timer and default/invalid delays resolve to 10000ms', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `worker-shutdown-delay-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-worker-delay-${process.pid}.cjs`);
  const port = 44000 + Math.floor(Math.random() * 10000);
  const gateway = await createLoopbackGateway();
  let running = null;

  try {
    writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

    // 1. Create customer while disabled so signup welcome stays queued, then stop server
    running = await spawnIsolatedServer({
      dbPath,
      preloadPath,
      port,
      gateway,
      extraEnv: {
        NOTIFICATION_WORKER_ENABLED: undefined
      }
    });
    const signup = await apiCall(running.baseUrl, '/auth/signup', {
      method: 'POST',
      body: { name: 'Delay Patron', email: 'delay-patron@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(signup.status, 201);
    const customerId = signup.payload.user.id;
    await stopServerCleanly(running.child);
    running = null;

    insertDeliveryRow(dbPath, {
      id: 'deliv-delay-shutdown-q',
      recipientUserId: customerId,
      channel: 'email',
      status: 'queued'
    });
    const beforeShutdown = snapshotDelivery(dbPath, 'deliv-delay-shutdown-q');

    // 2. Default start delay when NOTIFICATION_WORKER_START_DELAY_MS is unset -> 10000ms
    running = await spawnIsolatedServer({
      dbPath,
      preloadPath,
      port,
      gateway,
      extraEnv: {
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: undefined
      }
    });
    assert.match(running.getLogs(), /startDelayMs=10000,/);

    // Immediately send SIGTERM before start-delay timer fires (must clear timer and exit promptly)
    const stoppedDefault = await stopServerCleanly(running.child);
    running = null;
    assert.equal(stoppedDefault.exitCode, 0);
    assert.ok(stoppedDefault.elapsedMs < 4000, `Shutdown waited unexpectedly long (${stoppedDefault.elapsedMs}ms)`);
    assert.equal(gateway.emails.length, 0, 'Clearing start-delay timer must prevent dispatch');
    assert.deepEqual(snapshotDelivery(dbPath, 'deliv-delay-shutdown-q'), beforeShutdown);

    // 3. Invalid start delay falls back safely to 10000ms and clears cleanly on SIGTERM
    running = await spawnIsolatedServer({
      dbPath,
      preloadPath,
      port,
      gateway,
      extraEnv: {
        NOTIFICATION_WORKER_ENABLED: '1',
        NOTIFICATION_WORKER_START_DELAY_MS: '-250'
      }
    });
    assert.match(running.getLogs(), /startDelayMs=10000,/);
    const stoppedInvalid = await stopServerCleanly(running.child);
    running = null;
    assert.equal(stoppedInvalid.exitCode, 0);
    assert.ok(stoppedInvalid.elapsedMs < 4000);
    assert.equal(gateway.emails.length, 0);
    assert.deepEqual(snapshotDelivery(dbPath, 'deliv-delay-shutdown-q'), beforeShutdown);
  } finally {
    if (running?.child) await stopServerCleanly(running.child);
    await gateway.close();
    removeSqliteFiles(dbPath);
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});
