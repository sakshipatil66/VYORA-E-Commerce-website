import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const databasePath = join(projectRoot, 'data', 'isolated-test', `returns-refunds-${process.pid}-${Date.now()}.sqlite`);
const qaPreload = join(tmpdir(), `tsx-qa-preload-${process.pid}.cjs`);
const port = 32000 + Math.floor(Math.random() * 20000);
const baseUrl = `http://127.0.0.1:${port}/api`;
const uncertainGatewayKey = 'qa-ambiguous-refund-001';

test('isolated return to manual refund workflow and inspection validation', async () => {
  let server;
  let gatewayServer;
  let serverOutput = '';
  const capturedEmails = [];
  const capturedWhatsApp = [];
  let failNextFailedStatusEmail = false;
  const gatewayRefunds = new Map();
  const gatewayRequests = [];
  try {
    writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    gatewayServer = createServer(async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const bodyText = Buffer.concat(chunks).toString('utf8');
      const body = bodyText ? JSON.parse(bodyText) : {};
      const idempotencyKey = request.headers['x-refund-idempotency'] || '';
      gatewayRequests.push({ method: request.method, url: request.url, idempotencyKey, body });
      const send = (statusCode, value) => {
        response.writeHead(statusCode, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(value));
      };
      if (request.url === '/capture/email') {
        if (failNextFailedStatusEmail && body.to === 'qa-customer@vyora.invalid' && body.text?.includes('Current status: failed')) { failNextFailedStatusEmail = false; return send(503, { error: 'QA simulated SMTP outage' }); }
        capturedEmails.push(body);
        return send(200, { accepted: true });
      }
      if (request.url === '/capture/whatsapp') {
        capturedWhatsApp.push(body);
        return send(200, { messages: [{ id: `wamid.qa.${capturedWhatsApp.length}` }] });
      }
      const refundPost = request.url.match(/^\/v1\/payments\/([^/]+)\/refund$/);
      if (request.method === 'POST' && refundPost) {
        if (idempotencyKey.startsWith('qa-online-400-')) {
          return send(400, { error: { description: 'Gateway deterministic validation rejection QA' } });
        }
        if (idempotencyKey.startsWith('qa-online-absent-')) {
          return send(504, { error: { description: 'Simulated gateway timeout without creating refund' } });
        }
        if (idempotencyKey.startsWith('qa-online-retry-') && gatewayRequests.filter((entry) => entry.idempotencyKey === idempotencyKey).length === 1) {
          return send(502, { error: { description: 'Simulated request lost before gateway acceptance' } });
        }
        let refund = gatewayRefunds.get(idempotencyKey);
        if (!refund) {
          const isUnlinkedAmbiguous = idempotencyKey.startsWith('qa-ambiguous-unlinked-');
          refund = {
            id: `rfnd_qa_${gatewayRefunds.size + 1}`,
            payment_id: decodeURIComponent(refundPost[1]),
            amount: body.amount,
            status: idempotencyKey.startsWith('qa-online-failed-') ? 'failed' : 'pending',
            notes: isUnlinkedAmbiguous ? {} : (body.notes || {})
          };
          gatewayRefunds.set(idempotencyKey, refund);
        }
        if ((idempotencyKey === uncertainGatewayKey || idempotencyKey.startsWith('qa-ambiguous-unlinked-')) && gatewayRequests.filter((entry) => entry.idempotencyKey === idempotencyKey).length === 1) {
          refund.status = 'processed';
          return send(502, { error: { description: 'Simulated lost create response after acceptance' } });
        }
        return send(200, refund);
      }
      const refundList = request.url.match(/^\/v1\/payments\/([^/]+)\/refunds(?:\?.*)?$/);
      if (request.method === 'GET' && refundList) {
        const items = [...gatewayRefunds.values()].filter((refund) => refund.payment_id === decodeURIComponent(refundList[1]));
        items.forEach((refund) => { refund.status = 'processed'; });
        return send(200, { entity: 'collection', count: items.length, items });
      }
      const refundGet = request.url.match(/^\/v1\/refunds\/([^/?]+)$/);
      if (request.method === 'GET' && refundGet) {
        await delay(40);
        const refund = [...gatewayRefunds.values()].find((entry) => entry.id === decodeURIComponent(refundGet[1]));
        if (!refund) return send(404, { error: { description: 'Refund not found' } });
        refund.status = 'processed';
        return send(200, refund);
      }
      return send(404, { error: { description: 'Unexpected fake gateway request' } });
    });
    await new Promise((resolveListen, rejectListen) => {
      gatewayServer.once('error', rejectListen);
      gatewayServer.listen(0, '127.0.0.1', resolveListen);
    });
    const gatewayAddress = gatewayServer.address();
    assert.ok(gatewayAddress && typeof gatewayAddress === 'object');
    server = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_RAZORPAY_MOCK_URL: `http://127.0.0.1:${gatewayAddress.port}/v1`,
        RAZORPAY_WEBHOOK_SECRET: 'qa-webhook-secret',
        WHATSAPP_APP_SECRET: 'qa-whatsapp-app-secret',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'qa-whatsapp-verify-token',
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/email`,
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/whatsapp`,
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        DATABASE_PATH: databasePath,
        ADMIN_EMAIL: 'qa-admin@vyora.invalid',
        PORT: String(port),
        API_PORT: String(port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    server.stdout.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });
    server.stderr.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });

    let ready = false;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (server.exitCode !== null) break;
      try {
        const response = await fetch(`${baseUrl}/health`);
        if (response.ok) {
          const health = await response.json();
          if (health.testMode === true && health.database?.provider === 'sqlite' && health.database?.status === 'connected') {
            assert.equal(health.database.databasePathConfigured, true, 'QA must report an explicit isolated database path');
            assert.equal(health.database.durability, 'configured_unverified', 'health must not claim filesystem durability it cannot verify');
            assert.ok(health.database.tableCount >= 1, 'health should report schema presence without exposing data');
            ready = true;
            break;
          }
        }
      } catch { /* API is still starting */ }
      await delay(250);
    }
    assert.ok(ready, `QA API did not start in isolated test mode.\n${serverOutput}`);

    const call = async (path, { token, method = 'GET', body } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      const payload = await response.json();
      return { status: response.status, payload };
    };
    const signup = async (name, email, phone = '') => {
      const result = await call('/auth/signup', {
        method: 'POST',
        body: { name, email, phone, password: 'QA-only-password-123!' }
      });
      assert.equal(result.status, 201, JSON.stringify(result.payload));
      return result.payload.sessionToken;
    };

    const adminToken = await signup('QA Admin', 'qa-admin@vyora.invalid');
    const customerToken = await signup('QA Customer', 'qa-customer@vyora.invalid', '9876543210');
    assert.equal((await call('/auth/whatsapp-consent', { token: customerToken, method: 'PUT', body: { optIn: true } })).status, 200);
    const otherCustomerToken = await signup('Other Customer', 'qa-other@vyora.invalid');
    const onlineCustomerToken = await signup('Online QA Customer', 'qa-online@vyora.invalid', '9876543211');
    assert.equal((await call('/auth/whatsapp-consent', { token: onlineCustomerToken, method: 'PUT', body: { optIn: true } })).status, 200);
    const demoLogin = await call('/auth/admin/login', { method: 'POST', body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' } });
    assert.equal(demoLogin.status, 200, JSON.stringify(demoLogin.payload));
    assert.equal(demoLogin.payload.user.role, 'admin');
    assert.equal(demoLogin.payload.user.staffRole, 'super_admin');
    assert.equal((await call('/admin/returns', { token: demoLogin.payload.sessionToken })).status, 200, 'QA demo admin should access authorized return modules');
    assert.equal((await call('/admin/refunds', { token: demoLogin.payload.sessionToken })).status, 200, 'QA demo admin should access authorized refund modules');
    assert.equal((await call('/admin/returns', { token: customerToken })).status, 403, 'customers must not access admin returns');
    assert.equal((await call('/admin/refunds', { token: customerToken })).status, 403, 'customers must not access admin refunds');
    assert.equal((await call('/admin/notification-settings', { token: customerToken })).status, 403, 'customers must not access notification settings');
    assert.equal((await call('/admin/notification-deliveries', { token: customerToken })).status, 403, 'customers must not access delivery history');
    const channelSettings = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(channelSettings.status, 200, JSON.stringify(channelSettings.payload));
    assert.equal(channelSettings.payload.providers.emailConfigured, true, 'email QA capture sink should appear configured');
    assert.equal(channelSettings.payload.providers.whatsappConfigured, true, 'WhatsApp mock should appear configured');
    const eventPreferenceOff = { ...channelSettings.payload.settings, events: { ...channelSettings.payload.settings.events, return_requested: false } };
    assert.equal((await call('/admin/notification-settings', { token: adminToken, method: 'PUT', body: { settings: eventPreferenceOff } })).status, 200);
    assert.equal((await call('/admin/notification-settings', { token: adminToken })).payload.settings.events.return_requested, false, 'event preferences should persist');
    const disabledRequestEvent = { ...eventPreferenceOff, whatsappEnabled: false, events: { ...eventPreferenceOff.events, return_requested: true } };
    assert.equal((await call('/admin/notification-settings', { token: adminToken, method: 'PUT', body: { settings: disabledRequestEvent } })).status, 200);
    const catalog = await call('/products', { token: customerToken });
    assert.equal(catalog.status, 200);
    const products = catalog.payload.filter((product) => product.isActive && product.stockQuantity > 2);
    assert.ok(products.length >= 2, 'QA database should seed at least two available products');
    const returnedProducts = products.slice(0, 2);

    for (const product of returnedProducts) {
      const added = await call('/cart/items', {
        token: customerToken,
        method: 'POST',
        body: { productId: product.id, quantity: 1 }
      });
      assert.equal(added.status, 201, JSON.stringify(added.payload));
    }
    const placed = await call('/orders', {
      token: customerToken,
      method: 'POST',
      body: {
        address: {
          id: 'qa-address', fullName: 'QA Customer', phone: '9876543210',
          pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street',
          type: 'Home', isDefault: true
        },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-order-${Date.now()}`
      }
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    const order = placed.payload.order;
    assert.equal(order.paymentMethod, 'COD');
    assert.equal(order.paymentStatus, 'Pending COD');
    const earlyCodRefund = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: order.id, mode: 'manual', method: 'manual_cod', amount: 1, idempotencyKey: `qa-early-cod-${Date.now()}`, notes: 'QA only' }
    });
    assert.equal(earlyCodRefund.status, 400, 'undelivered COD orders must not be refunded');

    for (const status of ['processing', 'shipped', 'delivered']) {
      const update = await call(`/orders/${encodeURIComponent(order.id)}/status`, {
        token: adminToken, method: 'PATCH', body: { status }
      });
      assert.equal(update.status, 200, JSON.stringify(update.payload));
    }

    const createdReturn = await call('/returns', {
      token: customerToken,
      method: 'POST',
      body: {
        orderId: order.id, reason: 'damaged', description: 'QA workflow',
        items: returnedProducts.map((product) => ({ productId: product.id, quantity: 1 }))
      }
    });
    assert.equal(createdReturn.status, 201, JSON.stringify(createdReturn.payload));
    const returnRequest = createdReturn.payload.returnRequest;
    assert.equal(returnRequest.status, 'pending');
    const waitForDelivery = async (eventType, audience, channel, status, timeout = 5000, targetReturnId = returnRequest.id) => {
      const until = Date.now() + timeout;
      let observed = [];
      while (Date.now() < until) {
        const history = await call('/admin/notification-deliveries', { token: adminToken });
        observed = history.payload.deliveries.filter((entry) => entry.eventType === eventType && entry.audience === audience && entry.channel === channel && (entry.returnId === targetReturnId || entry.entityId === targetReturnId));
        const delivery = observed.find((entry) => entry.status === status);
        if (delivery) return delivery;
        await delay(50);
      }
      assert.fail(`Timed out waiting for ${eventType}/${audience}/${channel}/${status}; observed=${JSON.stringify(observed)}; server=${serverOutput.slice(-1500)}`);
    };
    const waitForNotificationsSettled = async (timeout = 5000) => {
      const until = Date.now() + timeout;
      let queued = [];
      while (Date.now() < until) {
        const history = await call('/admin/notification-deliveries?limit=200', { token: adminToken });
        assert.equal(history.status, 200, JSON.stringify(history.payload));
        queued = history.payload.deliveries.filter((entry) => entry.status === 'queued');
        if (queued.length === 0) return;
        await delay(25);
      }
      assert.fail(`Timed out waiting for queued notifications to settle; queued=${JSON.stringify(queued)}; server=${serverOutput.slice(-1500)}`);
    };
    const submittedEmail = await waitForDelivery('return_requested', 'customer', 'email', 'sent');
    assert.match(submittedEmail.recipient, /^qa\*\*\*/);
    await waitForDelivery('admin_new_return', 'admin', 'email', 'sent');
    const requestHistory = await call('/admin/notification-deliveries', { token: adminToken });
    assert.equal(
      requestHistory.payload.deliveries.some(
        (entry) => entry.eventType === 'return_requested' && entry.channel === 'whatsapp' && (entry.status === 'queued' || entry.status === 'sent')
      ),
      false,
      'disabled WhatsApp channel must not queue or send return_requested notifications'
    );
    const reenabledSettings = { ...disabledRequestEvent, whatsappEnabled: true, events: { ...disabledRequestEvent.events, return_requested: true } };
    assert.equal((await call('/admin/notification-settings', { token: adminToken, method: 'PUT', body: { settings: reenabledSettings } })).status, 200);
    assert.ok(capturedEmails.some((entry) => entry.to === 'qa-customer@vyora.invalid' && entry.text.includes(`Order ID: ${order.id}`) && entry.text.includes(`Return ID: ${returnRequest.id}`) && entry.text.includes('Refund amount: ₹') && entry.text.includes('Current status: pending')), 'customer email should include order, return, amount and status');
    assert.ok(capturedEmails.some((entry) => entry.to === 'demo.admin@vyora.local' || entry.to === 'qa-admin@vyora.invalid'), 'new return should notify an authorized admin address');

    const deniedRead = await call(`/returns/${encodeURIComponent(returnRequest.id)}`, { token: otherCustomerToken });
    assert.equal(deniedRead.status, 404, 'another customer must not read this return');

    await waitForNotificationsSettled();
    const otherAsAnalystDb = new DatabaseSync(databasePath);
    otherAsAnalystDb.prepare("UPDATE users SET role='admin', staff_role='analyst', permissions_json='[\"view_reports\"]' WHERE email = ?")
      .run('qa-other@vyora.invalid');
    otherAsAnalystDb.close();
    assert.equal((await call('/admin/returns', { token: otherCustomerToken })).status, 403, 'analyst role must not access returns');
    assert.equal((await call('/admin/refunds', { token: otherCustomerToken })).status, 403, 'analyst role must not access refunds');
    assert.equal((await call('/admin/notification-settings', { token: otherCustomerToken })).status, 403, 'analyst without notification permission cannot read settings');

    for (const [status, method] of [['approved', 'PATCH'], ['received', 'PATCH']]) {
      const update = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/status`, {
        token: adminToken, method,
        body: { status, adminNotes: 'QA workflow step' }
      });
      assert.equal(update.status, 200, JSON.stringify(update.payload));
    }
    await waitForDelivery('return_received', 'customer', 'email', 'sent');
    const approvedWhatsApp = await waitForDelivery('return_approved', 'customer', 'whatsapp', 'sent');
    assert.ok(
      capturedWhatsApp.some(
        (entry) =>
          entry.to === '919876543210' &&
          entry.template?.name === 'qa_return_approved' &&
          entry.template?.components?.[0]?.parameters?.length === 4
      ),
      'return approval should use the mocked WhatsApp template path with normalized country code and fixed parameter count'
    );
    const whatsappStatusBody = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: approvedWhatsApp.providerMessageId, status: 'delivered' }] } }] }] });
    const whatsappSignature = `sha256=${createHmac('sha256', 'qa-whatsapp-app-secret').update(whatsappStatusBody).digest('hex')}`;
    const whatsappStatusResult = await fetch(`${baseUrl}/webhooks/whatsapp`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': whatsappSignature }, body: whatsappStatusBody });
    assert.equal(whatsappStatusResult.status, 200, await whatsappStatusResult.text());
    await waitForDelivery('return_approved', 'customer', 'whatsapp', 'delivered');
    const readStatusBody = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: approvedWhatsApp.providerMessageId, status: 'read' }] } }] }] });
    const readStatusSignature = `sha256=${createHmac('sha256', 'qa-whatsapp-app-secret').update(readStatusBody).digest('hex')}`;
    const readStatusResponse = await fetch(`${baseUrl}/webhooks/whatsapp`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': readStatusSignature }, body: readStatusBody });
    assert.equal(readStatusResponse.status, 200);
    await waitForDelivery('return_approved', 'customer', 'whatsapp', 'read');
    await fetch(`${baseUrl}/webhooks/whatsapp`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': whatsappSignature }, body: whatsappStatusBody });
    await waitForDelivery('return_approved', 'customer', 'whatsapp', 'read');
    const invalidWhatsappSignature = await fetch(`${baseUrl}/webhooks/whatsapp`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': `sha256=${'0'.repeat(64)}` }, body: whatsappStatusBody });
    assert.equal(invalidWhatsappSignature.status, 401, 'WhatsApp status callbacks must validate their signature');

    const inspectionLines = returnedProducts.map((product, index) => ({
      productId: product.id,
      receivedQuantity: 1,
      restockableQuantity: index === 0 ? 1 : 0,
      damagedQuantity: index === 0 ? 0 : 1
    }));
    const omittedLine = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: inspectionLines.slice(0, 1) }
    });
    assert.equal(omittedLine.status, 400, 'inspection must reject omitted return items');
    const duplicateLine = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: [inspectionLines[0], inspectionLines[0]] }
    });
    assert.equal(duplicateLine.status, 400, 'inspection must reject duplicate return items');

    const inspected = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: inspectionLines, adminNotes: 'QA inspected' }
    });
    assert.equal(inspected.status, 200, JSON.stringify(inspected.payload));
    assert.equal(inspected.payload.returnRequest.status, 'inspected');
    assert.equal(inspected.payload.returnRequest.items[0].restocked, true);
    await waitForDelivery('return_inspected', 'customer', 'email', 'sent');
    await waitForDelivery('admin_inspection_completed', 'admin', 'email', 'sent');
    const inventoryAfterInspection = await call('/products', { token: customerToken });
    assert.equal(inventoryAfterInspection.payload.find((product) => product.id === returnedProducts[0].id).stockQuantity, returnedProducts[0].stockQuantity, 'restock must restore exactly one sold unit');
    assert.equal(inventoryAfterInspection.payload.find((product) => product.id === returnedProducts[1].id).stockQuantity, returnedProducts[1].stockQuantity - 1, 'non-restockable return units must not increase inventory');
    const duplicateStockInspection = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: inspectionLines }
    });
    assert.equal(duplicateStockInspection.status, 409, 're-inspection must not restock units twice');
    const inventoryAfterRetry = await call('/products', { token: customerToken });
    assert.equal(inventoryAfterRetry.payload.find((product) => product.id === returnedProducts[0].id).stockQuantity, returnedProducts[0].stockQuantity, 'rejected re-inspection must leave stock unchanged');

    const rejectedCustomerToken = await signup('Rejected QA Customer', 'qa-rejected@vyora.invalid', '9876543212');
    assert.equal((await call('/auth/whatsapp-consent', { token: rejectedCustomerToken, method: 'PUT', body: { optIn: true } })).status, 200);
    await call('/cart/items', { token: rejectedCustomerToken, method: 'POST', body: { productId: returnedProducts[0].id, quantity: 1 } });
    const rejectedOrderResult = await call('/orders', { token: rejectedCustomerToken, method: 'POST', body: { address: { id: 'qa-reject-address', fullName: 'Rejected QA Customer', phone: '9876543212', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true }, paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-rejected-order-${Date.now()}` } });
    assert.equal(rejectedOrderResult.status, 201, JSON.stringify(rejectedOrderResult.payload));
    const rejectedOrder = rejectedOrderResult.payload.order;
    for (const status of ['processing', 'shipped', 'delivered']) assert.equal((await call(`/orders/${encodeURIComponent(rejectedOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status } })).status, 200);
    // Legacy delivered orders without any verifiable delivery timestamp must fail closed.
    await waitForNotificationsSettled();
    const legacyDb = new DatabaseSync(databasePath);
    const legacyStored = legacyDb.prepare('SELECT data_json FROM orders WHERE id = ?').get(rejectedOrder.id);
    const legacyDeliveredHistory = legacyDb.prepare("SELECT rowid, created_at FROM shipment_history WHERE order_id = ? AND shipment_status = 'delivered'").all(rejectedOrder.id);
    const legacyData = JSON.parse(legacyStored.data_json);
    legacyData.statusHistory = (legacyData.statusHistory || []).filter((event) => event.status !== 'delivered');
    if (legacyData.shipment) {
      delete legacyData.shipment.actualDeliveryDate;
      delete legacyData.shipment.deliveredDate;
    }
    legacyDb.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(legacyData), rejectedOrder.id);
    legacyDb.prepare("UPDATE shipment_history SET created_at = 'invalid-delivery-date' WHERE order_id = ? AND shipment_status = 'delivered'").run(rejectedOrder.id);
    legacyDb.close();
    const unverifiedDeliveryReturn = await call('/returns', {
      token: rejectedCustomerToken, method: 'POST',
      body: { orderId: rejectedOrder.id, reason: 'other', items: [{ productId: returnedProducts[0].id, quantity: 1 }] }
    });
    assert.equal(unverifiedDeliveryReturn.status, 400, 'missing delivery evidence must not start a new return window');
    assert.match(unverifiedDeliveryReturn.payload.error, /cannot verify the delivery date/i);
    await waitForNotificationsSettled();
    const restoreLegacyDb = new DatabaseSync(databasePath);
    restoreLegacyDb.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(legacyStored.data_json, rejectedOrder.id);
    const restoreHistoryDate = restoreLegacyDb.prepare('UPDATE shipment_history SET created_at = ? WHERE rowid = ?');
    for (const entry of legacyDeliveredHistory) restoreHistoryDate.run(entry.created_at, entry.rowid);
    restoreLegacyDb.close();
    const rejectedReturnResult = await call('/returns', { token: rejectedCustomerToken, method: 'POST', body: { orderId: rejectedOrder.id, reason: 'other', items: [{ productId: returnedProducts[0].id, quantity: 1 }] } });
    assert.equal(rejectedReturnResult.status, 201, JSON.stringify(rejectedReturnResult.payload));
    const rejectedReturn = rejectedReturnResult.payload.returnRequest;
    const rejectedStatus = await call(`/admin/returns/${encodeURIComponent(rejectedReturn.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'rejected', adminNotes: 'QA rejection flow' } });
    assert.equal(rejectedStatus.status, 200, JSON.stringify(rejectedStatus.payload));
    await waitForDelivery('return_rejected', 'customer', 'email', 'sent', 5000, rejectedReturn.id);
    await waitForDelivery('return_rejected', 'customer', 'whatsapp', 'sent', 5000, rejectedReturn.id);

    const forbiddenGateway = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: {
        orderId: order.id, returnId: returnRequest.id, mode: 'razorpay', method: 'razorpay',
        amount: returnRequest.estimatedRefundAmount, idempotencyKey: `qa-gateway-${Date.now()}`
      }
    });
    assert.equal(forbiddenGateway.status, 400, 'Razorpay refunds must reject COD orders even in mock mode');

    const verifiedAmount = returnRequest.estimatedRefundAmount;
    const firstPartialAmount = Math.round(verifiedAmount * 0.4 * 100) / 100;
    const failedAttemptRequest = {
      orderId: order.id, returnId: returnRequest.id, mode: 'manual', method: 'manual_cod',
      amount: firstPartialAmount, idempotencyKey: `qa-failed-refund-${Date.now()}`,
      notes: 'QA-only manual payout', markCompleted: false
    };
    const failedAttempt = await call('/admin/refunds', { token: adminToken, method: 'POST', body: failedAttemptRequest });
    assert.equal(failedAttempt.status, 201, JSON.stringify(failedAttempt.payload));
    assert.equal(failedAttempt.payload.refund.status, 'pending');
    await waitForDelivery('refund_initiated', 'customer', 'email', 'sent');
    failNextFailedStatusEmail = true;
    const failed = await call(`/admin/refunds/${encodeURIComponent(failedAttempt.payload.refund.id)}`, {
      token: adminToken, method: 'PATCH', body: { status: 'failed', notes: 'QA payout failed' }
    });
    assert.equal(failed.status, 200, JSON.stringify(failed.payload));
    assert.equal(failed.payload.refund.status, 'failed');
    await waitForDelivery('refund_failed', 'customer', 'whatsapp', 'sent');
    await waitForDelivery('admin_refund_failed', 'admin', 'email', 'sent');
    const failedEmailDelivery = await waitForDelivery('refund_failed', 'customer', 'email', 'failed');
    assert.match(failedEmailDelivery.lastError, /HTTP 503/);
    assert.equal((await call(`/admin/notification-deliveries/${encodeURIComponent(failedEmailDelivery.id)}/retry`, { token: otherCustomerToken, method: 'POST', body: {} })).status, 403, 'staff without notification permission cannot retry deliveries');
    const retryDelivery = await call(`/admin/notification-deliveries/${encodeURIComponent(failedEmailDelivery.id)}/retry`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(retryDelivery.status, 202, JSON.stringify(retryDelivery.payload));
    await waitForDelivery('refund_failed', 'customer', 'email', 'sent');
    assert.equal((await call(`/admin/notification-deliveries/${encodeURIComponent(failedEmailDelivery.id)}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 409, 'a retried notification cannot be queued twice');
    assert.equal(failed.status, 200, 'notification provider failure must not interrupt refund state changes');

    const retryRequest = {
      ...failedAttemptRequest,
      idempotencyKey: `qa-refund-retry-${Date.now()}`,
      notes: 'QA-only payout retry', markCompleted: true
    };
    const refund = await call('/admin/refunds', { token: adminToken, method: 'POST', body: retryRequest });
    assert.equal(refund.status, 201, JSON.stringify(refund.payload));
    assert.equal(refund.payload.refund.status, 'manually_completed');
    await waitForDelivery('refund_successful', 'customer', 'email', 'sent');

    const secondPartialRequest = {
      ...retryRequest,
      amount: Math.round((verifiedAmount - firstPartialAmount) * 100) / 100,
      idempotencyKey: `qa-refund-second-${Date.now()}`
    };
    const secondPartial = await call('/admin/refunds', { token: adminToken, method: 'POST', body: secondPartialRequest });
    assert.equal(secondPartial.status, 201, JSON.stringify(secondPartial.payload));
    assert.equal(secondPartial.payload.refund.status, 'manually_completed');

    const replay = await call('/admin/refunds', { token: adminToken, method: 'POST', body: retryRequest });
    assert.equal(replay.status, 200, JSON.stringify(replay.payload));
    assert.equal(replay.payload.idempotent, true);
    assert.equal(replay.payload.refund.id, refund.payload.refund.id);
    for (const [label, changedRequest] of [
      ['order', { ...retryRequest, orderId: rejectedOrder.id }],
      ['amount', { ...retryRequest, amount: retryRequest.amount + 0.01 }],
      ['method', { ...retryRequest, method: 'manual_bank' }],
      ['linked return', { ...retryRequest, returnId: undefined }]
    ]) {
      const mismatch = await call('/admin/refunds', { token: adminToken, method: 'POST', body: changedRequest });
      assert.equal(mismatch.status, 409, `idempotency key reuse with a different ${label} must be rejected`);
      assert.match(mismatch.payload.error, /already used for a different refund request/i);
    }

    const customerReturns = await call('/returns', { token: customerToken });
    const finalReturn = customerReturns.payload.returns.find((entry) => entry.id === returnRequest.id);
    assert.equal(finalReturn.status, 'refunded');
    assert.equal(finalReturn.refundedAmount, verifiedAmount);
    assert.equal(finalReturn.refunds.length, 3, 'customer return details must include pending/failed/completed refund history');
    const refundLedger = await call('/admin/refunds', { token: adminToken });
    assert.equal(refundLedger.payload.refunds.filter((entry) => entry.orderId === order.id && entry.status === 'manually_completed').length, 2);

    // A synthetic online order is created without any payment gateway call.
    const onlineProduct = returnedProducts[0];
    const onlineCart = await call('/cart/items', { token: onlineCustomerToken, method: 'POST', body: { productId: onlineProduct.id, quantity: 1 } });
    assert.equal(onlineCart.status, 201);
    const onlinePlaced = await call('/orders', {
      token: onlineCustomerToken, method: 'POST',
      body: {
        address: { id: 'qa-online-address', fullName: 'Other Customer', phone: '9876543211', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-online-fixture-${Date.now()}`
      }
    });
    assert.equal(onlinePlaced.status, 201, JSON.stringify(onlinePlaced.payload));
    const onlineOrder = onlinePlaced.payload.order;
    for (const status of ['processing', 'shipped', 'delivered']) {
      const update = await call(`/orders/${encodeURIComponent(onlineOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status } });
      assert.equal(update.status, 200, JSON.stringify(update.payload));
    }
    await waitForNotificationsSettled();
    const onlineDb = new DatabaseSync(databasePath);
    const storedOnlineOrder = onlineDb.prepare('SELECT data_json FROM orders WHERE id = ?').get(onlineOrder.id);
    const onlineData = JSON.parse(storedOnlineOrder.data_json);
    onlineData.paymentMethod = 'Card';
    onlineData.paymentStatus = 'Paid';
    onlineData.paymentId = 'pay_qa_synthetic_no_charge';
    onlineDb.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(onlineData), onlineOrder.id);
    onlineDb.close();

    const onlineReturnResult = await call('/returns', {
      token: onlineCustomerToken, method: 'POST',
      body: { orderId: onlineOrder.id, reason: 'defective', items: [{ productId: onlineProduct.id, quantity: 1 }] }
    });
    assert.equal(onlineReturnResult.status, 201, JSON.stringify(onlineReturnResult.payload));
    const onlineReturn = onlineReturnResult.payload.returnRequest;
    for (const status of ['approved', 'received']) {
      const update = await call(`/admin/returns/${encodeURIComponent(onlineReturn.id)}/status`, { token: adminToken, method: 'PATCH', body: { status, adminNotes: 'QA online refund flow' } });
      assert.equal(update.status, 200, JSON.stringify(update.payload));
    }
    const onlineInspection = await call(`/admin/returns/${encodeURIComponent(onlineReturn.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: [{ productId: onlineProduct.id, receivedQuantity: 1, restockableQuantity: 0, damagedQuantity: 1 }] }
    });
    assert.equal(onlineInspection.status, 200, JSON.stringify(onlineInspection.payload));

    const onlineRefundAmount = Math.round(onlineReturn.estimatedRefundAmount * 0.5 * 100) / 100;
    const ambiguousKeyRequest = {
      orderId: onlineOrder.id, returnId: onlineReturn.id, mode: 'razorpay', method: 'razorpay',
      amount: onlineRefundAmount, idempotencyKey: uncertainGatewayKey, notes: 'QA simulated gateway refund'
    };
    const ambiguous = await call('/admin/refunds', { token: adminToken, method: 'POST', body: ambiguousKeyRequest });
    assert.equal(ambiguous.status, 502, 'simulated accepted refund with lost response must remain unconfirmed');
    await waitForDelivery('refund_delayed', 'customer', 'email', 'sent', 5000, onlineReturn.id);
    await waitForDelivery('refund_delayed', 'customer', 'whatsapp', 'sent', 5000, onlineReturn.id);
    await waitForDelivery('admin_refund_reconciliation', 'admin', 'email', 'sent', 5000, onlineReturn.id);
    const onlineLedger = await call('/admin/refunds', { token: adminToken });
    const unconfirmed = onlineLedger.payload.refunds.find((entry) => entry.returnId === onlineReturn.id);
    assert.ok(unconfirmed);
    assert.equal(unconfirmed.status, 'processing');
    assert.equal(unconfirmed.gatewayStatus, 'unconfirmed');
    assert.equal(unconfirmed.gatewayRefundId, undefined);

    const concurrentRecovery = await Promise.all([
      call(`/admin/refunds/${encodeURIComponent(unconfirmed.id)}/sync`, { token: adminToken, method: 'POST', body: {} }),
      call(`/admin/refunds/${encodeURIComponent(unconfirmed.id)}/sync`, { token: adminToken, method: 'POST', body: {} })
    ]);
    assert.ok(concurrentRecovery.every((result) => result.status === 200), JSON.stringify(concurrentRecovery));
    const recovered = await call('/returns', { token: onlineCustomerToken });
    const partiallyRefunded = recovered.payload.returns.find((entry) => entry.id === onlineReturn.id);
    assert.equal(partiallyRefunded.status, 'inspected');
    assert.equal(partiallyRefunded.refundedAmount, onlineRefundAmount, 'concurrent status reconciliation must settle the partial refund once');
    assert.equal(partiallyRefunded.refunds.filter((entry) => entry.status === 'successful').length, 1);

    const settledGatewayRefund = gatewayRefunds.get(uncertainGatewayKey);
    const webhookBody = JSON.stringify({
      event: 'refund.processed',
      payload: { refund: { entity: { id: settledGatewayRefund.id, notes: { vyoraRefundId: unconfirmed.id } } } }
    });
    const webhookSignature = createHmac('sha256', 'qa-webhook-secret').update(webhookBody).digest('hex');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const webhookResponse = await fetch(`${baseUrl}/webhooks/razorpay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': webhookSignature },
        body: webhookBody
      });
      assert.equal(webhookResponse.status, 200, await webhookResponse.text());
    }
    const afterDuplicateWebhook = await call('/returns', { token: onlineCustomerToken });
    const webhookReturn = afterDuplicateWebhook.payload.returns.find((entry) => entry.id === onlineReturn.id);
    assert.equal(webhookReturn.refundedAmount, onlineRefundAmount, 'duplicate webhook delivery must not settle the same refund twice');
    assert.equal(webhookReturn.timeline.length, partiallyRefunded.timeline.length, 'duplicate webhook must not append a second settlement event');

    const restOfOnlineRefund = Math.round((onlineReturn.estimatedRefundAmount - onlineRefundAmount) * 100) / 100;
    const failedOnlineKey = `qa-online-failed-${Date.now()}`;
    const failedOnlineRefund = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { ...ambiguousKeyRequest, amount: restOfOnlineRefund, idempotencyKey: failedOnlineKey }
    });
    assert.equal(failedOnlineRefund.status, 201, JSON.stringify(failedOnlineRefund.payload));
    assert.equal(failedOnlineRefund.payload.refund.status, 'failed', 'gateway failure must remain failed and leave the amount refundable');
    const beforeGatewayRetry = await call('/returns', { token: onlineCustomerToken });
    assert.equal(beforeGatewayRetry.payload.returns.find((entry) => entry.id === onlineReturn.id).refundedAmount, onlineRefundAmount);

    const onlineRetryKey = `qa-online-retry-${Date.now()}`;
    const retriedOnlineRefund = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { ...ambiguousKeyRequest, amount: restOfOnlineRefund, idempotencyKey: onlineRetryKey }
    });
    assert.equal(retriedOnlineRefund.status, 502, 'simulated second lost response must require safe reconciliation');
    const retryLedger = await call('/admin/refunds', { token: adminToken });
    const retryRecord = retryLedger.payload.refunds.find((entry) => entry.idempotencyKey === onlineRetryKey);
    assert.ok(retryRecord);
    assert.equal(retryRecord.gatewayRefundId, undefined);
    const reconcileRetry = await call(`/admin/refunds/${encodeURIComponent(retryRecord.id)}/sync`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(reconcileRetry.status, 200, JSON.stringify(reconcileRetry.payload));
    assert.equal(reconcileRetry.payload.refund.status, 'processing');
    const onlineStatusSync = await Promise.all([
      call(`/admin/refunds/${encodeURIComponent(retryRecord.id)}/sync`, { token: adminToken, method: 'POST', body: {} }),
      call(`/admin/refunds/${encodeURIComponent(retryRecord.id)}/sync`, { token: adminToken, method: 'POST', body: {} })
    ]);
    assert.ok(onlineStatusSync.every((result) => result.status === 200), JSON.stringify(onlineStatusSync));
    const fullyRefunded = await call('/returns', { token: onlineCustomerToken });
    const completedOnlineReturn = fullyRefunded.payload.returns.find((entry) => entry.id === onlineReturn.id);
    assert.equal(completedOnlineReturn.status, 'refunded');
    assert.equal(completedOnlineReturn.refundedAmount, onlineReturn.estimatedRefundAmount, 'multiple online partial refunds must sum to the verified return cap');
    await waitForNotificationsSettled();
    const notificationDb = new DatabaseSync(databasePath);
    const successfulEventDeliveries = notificationDb.prepare('SELECT COUNT(*) AS count FROM notification_deliveries WHERE event_key=?').get(`refund:${unconfirmed.id}:successful`);
    assert.equal(successfulEventDeliveries.count, 2, 'duplicate webhook and sync processing must not duplicate the customer email/WhatsApp event rows');
    const notificationRetry = notificationDb.prepare('SELECT status,attempt_count FROM notification_deliveries WHERE id=?').get(failedEmailDelivery.id);
    assert.equal(notificationRetry.status, 'sent');
    assert.equal(notificationRetry.attempt_count, 2, 'manual safe retry should make one additional provider attempt');
    const adminRecipientIds = notificationDb.prepare("SELECT recipient_user_id FROM notification_deliveries WHERE event_key=? AND audience='admin' AND channel='email'").all(`return:${returnRequest.id}:admin-new`).map((entry) => entry.recipient_user_id);
    const unauthorizedStaffRecipient = notificationDb.prepare("SELECT id FROM users WHERE email='qa-other@vyora.invalid'").get();
    assert.ok(!adminRecipientIds.includes(unauthorizedStaffRecipient.id), 'admin delivery should exclude staff without return permissions');
    notificationDb.close();
    assert.ok(gatewayRequests.some((entry) => entry.idempotencyKey === uncertainGatewayKey), 'gateway create must send its idempotency header');
    const retriedCreateCalls = gatewayRequests.filter((entry) => entry.method === 'POST' && entry.idempotencyKey === onlineRetryKey);
    assert.equal(retriedCreateCalls.length, 2, 'an ambiguous gateway create must retry the same idempotent request');
    assert.deepEqual(retriedCreateCalls[0].body, retriedCreateCalls[1].body, 'gateway retry must preserve the original amount and notes');
    assert.ok(gatewayRequests.some((entry) => entry.method === 'GET' && entry.url.includes('/payments/pay_qa_synthetic_no_charge/refunds')), 'ambiguous create must reconcile through the payment refund list');

    // --- AUDIT FIXES COVERAGE ---
    // 1. Failed manual refund immutability & strict manual completion validation
    const reopenFailed = await call(`/admin/refunds/${encodeURIComponent(failedAttempt.payload.refund.id)}`, {
      token: adminToken, method: 'PATCH', body: { status: 'manually_completed', referenceId: 'RETRY-REOPEN-1' }
    });
    assert.equal(reopenFailed.status, 409, 'failed manual refunds must not be reopened to manually_completed');

    // 2. Unpaid / legacy Pending COD guards, manual proof validation, & explicit reconcileCodCollection
    await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: returnedProducts[0].id, quantity: 1 } });
    const legacyCodRes = await call('/orders', {
      token: customerToken, method: 'POST',
      body: {
        address: { id: 'qa-addr-2', fullName: 'QA Customer', phone: '9876543210', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-legacy-cod-${Date.now()}`
      }
    });
    assert.equal(legacyCodRes.status, 201);
    const legacyCodOrder = legacyCodRes.payload.order;
    for (const s of ['processing', 'shipped', 'delivered']) {
      assert.equal((await call(`/orders/${encodeURIComponent(legacyCodOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: s } })).status, 200);
    }
    // Delivered COD auto-reconciles paymentStatus to Paid
    const deliveredOrdersCheck = await call('/orders', { token: customerToken });
    const autoReconciledCod = deliveredOrdersCheck.payload.orders.find((o) => o.id === legacyCodOrder.id);
    assert.equal(autoReconciledCod.paymentStatus, 'Paid', 'delivered COD order must auto-reconcile Pending COD -> Paid');

    // Simulate legacy delivered order still stuck in Pending COD
    await waitForNotificationsSettled();
    const auditDb = new DatabaseSync(databasePath);
    const storedCodRow = auditDb.prepare('SELECT data_json FROM orders WHERE id = ?').get(legacyCodOrder.id);
    const codJson = JSON.parse(storedCodRow.data_json);
    codJson.paymentStatus = 'Pending COD';
    auditDb.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(codJson), legacyCodOrder.id);
    auditDb.close();

    const unpaidCodReturn = await call('/returns', {
      token: customerToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, reason: 'damaged', items: [{ productId: returnedProducts[0].id, quantity: 1 }] }
    });
    assert.equal(unpaidCodReturn.status, 400, 'delivered Pending COD order must block return before cash reconciliation');

    const unpaidCodRefund = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, mode: 'manual', method: 'manual_bank', amount: 10, idempotencyKey: `qa-unrecon-${Date.now()}`, referenceId: 'UTR-UNRECON-1', markCompleted: true }
    });
    assert.equal(unpaidCodRefund.status, 400, 'manual refund on Pending COD order must fail without reconcileCodCollection');

    const shortBankRef = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, mode: 'manual', method: 'manual_bank', amount: 10, idempotencyKey: `qa-short-ref-${Date.now()}`, referenceId: 'AB', markCompleted: true, reconcileCodCollection: true }
    });
    assert.equal(shortBankRef.status, 400, 'manual_bank completion must require referenceId >= 3 chars');

    const placeholderCodNote = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, mode: 'manual', method: 'manual_cod', amount: 10, idempotencyKey: `qa-placeholder-cod-${Date.now()}`, notes: 'Refund for return RET-123', markCompleted: true, reconcileCodCollection: true }
    });
    assert.equal(placeholderCodNote.status, 400, 'manual_cod completion must reject generic placeholder notes without reference');

    const reconRefund = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, mode: 'manual', method: 'manual_bank', amount: 100, idempotencyKey: `qa-recon-ok-${Date.now()}`, referenceId: 'UTR-COD-RECON-01', markCompleted: true, reconcileCodCollection: true }
    });
    assert.equal(reconRefund.status, 201, JSON.stringify(reconRefund.payload));
    const ordersAfterRecon = await call('/orders', { token: customerToken });
    const reconOrder = ordersAfterRecon.payload.orders.find((o) => o.id === legacyCodOrder.id);
    assert.equal(reconOrder.paymentStatus, 'Partially Refunded');

    // Verify remainingOrderRefundCap <= 0 rejects new return
    const remainingCap = Math.round((reconOrder.total - 100) * 100) / 100;
    const drainOrderRefund = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, mode: 'manual', method: 'manual_bank', amount: remainingCap, idempotencyKey: `qa-drain-${Date.now()}`, referenceId: 'UTR-DRAIN-01', markCompleted: true }
    });
    assert.equal(drainOrderRefund.status, 201, JSON.stringify(drainOrderRefund.payload));
    const capZeroReturn = await call('/returns', {
      token: customerToken, method: 'POST',
      body: { orderId: legacyCodOrder.id, reason: 'damaged', items: [{ productId: returnedProducts[0].id, quantity: 1 }] }
    });
    assert.equal(capZeroReturn.status, 409, 'return must be rejected when remainingOrderRefundCap <= 0');

    // 3. Invalid shipment date & exact delivery ISO timestamp precedence
    const badShipDate = await call(`/orders/${encodeURIComponent(order.id)}/shipment`, {
      token: adminToken, method: 'PATCH', body: { actualDeliveryDate: '2026-02-30' }
    });
    assert.equal(badShipDate.status, 400, 'invalid calendar date in shipment update must be rejected');

    await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: returnedProducts[0].id, quantity: 1 } });
    const expiredOrderRes = await call('/orders', {
      token: customerToken, method: 'POST',
      body: {
        address: { id: 'qa-addr-3', fullName: 'QA Customer', phone: '9876543210', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-expired-ts-${Date.now()}`
      }
    });
    assert.equal(expiredOrderRes.status, 201);
    const expiredOrder = expiredOrderRes.payload.order;
    for (const s of ['processing', 'shipped', 'delivered']) {
      assert.equal((await call(`/orders/${encodeURIComponent(expiredOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: s } })).status, 200);
    }
    const nineDaysAgoIso = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString();
    await waitForNotificationsSettled();
    const tsDb = new DatabaseSync(databasePath);
    const expRow = tsDb.prepare('SELECT data_json FROM orders WHERE id = ?').get(expiredOrder.id);
    const expJson = JSON.parse(expRow.data_json);
    expJson.statusHistory = (expJson.statusHistory || []).map((ev) => (ev.status === 'delivered' ? { ...ev, timestamp: nineDaysAgoIso } : ev));
    tsDb.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(expJson), expiredOrder.id);
    tsDb.prepare("UPDATE shipment_history SET created_at = ? WHERE order_id = ? AND shipment_status = 'delivered'").run(nineDaysAgoIso, expiredOrder.id);
    tsDb.close();
    const todayDateOnly = new Date().toISOString().slice(0, 10);
    assert.equal((await call(`/orders/${encodeURIComponent(expiredOrder.id)}/shipment`, {
      token: adminToken, method: 'PATCH', body: { actualDeliveryDate: todayDateOnly }
    })).status, 200);
    const expiredReturnAttempt = await call('/returns', {
      token: customerToken, method: 'POST',
      body: { orderId: expiredOrder.id, reason: 'damaged', items: [{ productId: returnedProducts[0].id, quantity: 1 }] }
    });
    assert.equal(expiredReturnAttempt.status, 400, 'date-only actualDeliveryDate must NOT override exact delivered ISO timestamp');

    // 4. Category coupon proration + received/inspected rejection + zero received quantity + missing_item KPI
    const eligibleCat = returnedProducts[0].category;
    const ineligibleProd = products.find((p) => p.category !== eligibleCat) || returnedProducts[1];
    const couponCode = `QACAT${Date.now().toString().slice(-6)}`;
    const createdCouponRes = await call('/admin/coupons', {
      token: adminToken, method: 'POST',
      body: {
        code: couponCode,
        discountType: 'percentage',
        discountValue: 20,
        minOrderValue: 0,
        maxDiscount: 50000,
        description: 'QA Category Coupon',
        isActive: true,
        applicableCategories: [eligibleCat]
      }
    });
    assert.equal(createdCouponRes.status, 201, JSON.stringify(createdCouponRes.payload));

    await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: returnedProducts[0].id, quantity: 1 } });
    if (ineligibleProd.id !== returnedProducts[0].id && ineligibleProd.category !== eligibleCat) {
      await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: ineligibleProd.id, quantity: 1 } });
    }
    const catOrderRes = await call('/orders', {
      token: customerToken, method: 'POST',
      body: {
        address: { id: 'qa-addr-cat', fullName: 'QA Customer', phone: '9876543210', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', couponCode, idempotencyKey: `qa-cat-order-${Date.now()}`
      }
    });
    assert.equal(catOrderRes.status, 201, JSON.stringify(catOrderRes.payload));
    const catOrder = catOrderRes.payload.order;
    for (const s of ['processing', 'shipped', 'delivered']) {
      assert.equal((await call(`/orders/${encodeURIComponent(catOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: s } })).status, 200);
    }
    if (ineligibleProd.category !== eligibleCat) {
      const catReturnRes = await call('/returns', {
        token: customerToken, method: 'POST',
        body: { orderId: catOrder.id, reason: 'damaged', items: [{ productId: returnedProducts[0].id, quantity: 1 }] }
      });
      assert.equal(catReturnRes.status, 201, JSON.stringify(catReturnRes.payload));
      const expectedDiscountedItem = Math.round((returnedProducts[0].discountPrice - Number(catOrder.couponDiscount || 0)) * 100) / 100;
      assert.equal(catReturnRes.payload.returnRequest.estimatedRefundAmount, expectedDiscountedItem, 'category coupon discount must allocate exclusively to eligible category items');

      // Test zero received quantity (received -> inspected with 0 received -> inspected -> rejected allowed)
      assert.equal((await call(`/admin/returns/${encodeURIComponent(catReturnRes.payload.returnRequest.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } })).status, 200);
      assert.equal((await call(`/admin/returns/${encodeURIComponent(catReturnRes.payload.returnRequest.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'received' } })).status, 200);
      const rejectWithoutNotes = await call(`/admin/returns/${encodeURIComponent(catReturnRes.payload.returnRequest.id)}/status`, {
        token: adminToken, method: 'PATCH', body: { status: 'rejected' }
      });
      assert.equal(rejectWithoutNotes.status, 400, 'rejecting received return requires mandatory adminNotes');

      const zeroInspect = await call(`/admin/returns/${encodeURIComponent(catReturnRes.payload.returnRequest.id)}/inspect`, {
        token: adminToken, method: 'POST',
        body: { items: [{ productId: returnedProducts[0].id, receivedQuantity: 0, restockableQuantity: 0, damagedQuantity: 0 }], adminNotes: 'Empty box received' }
      });
      assert.equal(zeroInspect.status, 200, JSON.stringify(zeroInspect.payload));
      assert.equal(zeroInspect.payload.returnRequest.verifiedRefundAmount, 0);
      assert.equal(zeroInspect.payload.returnRequest.refundedAt, undefined, 'zero-value inspection must not fabricate refundedAt');
      assert.equal(zeroInspect.payload.returnRequest.status, 'inspected');

      // Inspected with 0 restock & 0 refunds CAN be rejected with notes
      const rejectInspectedZero = await call(`/admin/returns/${encodeURIComponent(catReturnRes.payload.returnRequest.id)}/status`, {
        token: adminToken, method: 'PATCH', body: { status: 'rejected', adminNotes: 'Rejected empty package after QC' }
      });
      assert.equal(rejectInspectedZero.status, 200, JSON.stringify(rejectInspectedZero.payload));
    }

    // Refunded return MUST NOT be rejectable (400)
    const rejectRefundedReturn = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/status`, {
      token: adminToken, method: 'PATCH', body: { status: 'rejected', adminNotes: 'Cannot reject refunded return' }
    });
    assert.equal(rejectRefundedReturn.status, 400);

    // missing_item approved return must NOT inflate pendingInspectionItems KPI
    const missRet = await call('/returns', {
      token: customerToken, method: 'POST',
      body: { orderId: catOrder.id, reason: 'missing_item', items: [{ productId: ineligibleProd.id, quantity: 1 }] }
    });
    assert.equal(missRet.status, 201);
    assert.equal((await call(`/admin/returns/${encodeURIComponent(missRet.payload.returnRequest.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } })).status, 200);
    const returnsSummaryRes = await call('/admin/returns', { token: adminToken });
    assert.equal(returnsSummaryRes.payload.stats.pendingInspectionItems, 0, 'missing_item return must not count toward pendingInspectionItems');

    // 5. Razorpay 4xx preservation, confirmed-absent verifyOnly + Mark Failed, unlinked same-amount 409, & unmatched webhook reconciliation
    await call('/cart/items', { token: onlineCustomerToken, method: 'POST', body: { productId: onlineProduct.id, quantity: 1 } });
    const online2Placed = await call('/orders', {
      token: onlineCustomerToken, method: 'POST',
      body: {
        address: { id: 'qa-online-addr-2', fullName: 'Online QA Customer', phone: '9876543211', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-online2-${Date.now()}`
      }
    });
    assert.equal(online2Placed.status, 201);
    const online2Order = online2Placed.payload.order;
    for (const s of ['processing', 'shipped', 'delivered']) {
      assert.equal((await call(`/orders/${encodeURIComponent(online2Order.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: s } })).status, 200);
    }
    await waitForNotificationsSettled();
    const o2Db = new DatabaseSync(databasePath);
    const o2Row = o2Db.prepare('SELECT data_json FROM orders WHERE id = ?').get(online2Order.id);
    const o2Data = JSON.parse(o2Row.data_json);
    o2Data.paymentMethod = 'Card';
    o2Data.paymentStatus = 'Paid';
    o2Data.paymentId = 'pay_qa_audit_online_2';
    o2Db.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(o2Data), online2Order.id);
    o2Db.close();

    // Inspected (unrefunded) return with restocked > 0 MUST NOT be rejectable (409)
    const o2Ret = await call('/returns', {
      token: onlineCustomerToken, method: 'POST',
      body: { orderId: online2Order.id, reason: 'damaged', items: [{ productId: onlineProduct.id, quantity: 1 }] }
    });
    assert.equal(o2Ret.status, 201);
    assert.equal((await call(`/admin/returns/${encodeURIComponent(o2Ret.payload.returnRequest.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } })).status, 200);
    assert.equal((await call(`/admin/returns/${encodeURIComponent(o2Ret.payload.returnRequest.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'received' } })).status, 200);
    assert.equal((await call(`/admin/returns/${encodeURIComponent(o2Ret.payload.returnRequest.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: [{ productId: onlineProduct.id, receivedQuantity: 1, restockableQuantity: 1, damagedQuantity: 0 }] }
    })).status, 200);
    const rejectRestockedInspected = await call(`/admin/returns/${encodeURIComponent(o2Ret.payload.returnRequest.id)}/status`, {
      token: adminToken, method: 'PATCH', body: { status: 'rejected', adminNotes: 'Cannot reject restocked return' }
    });
    assert.equal(rejectRestockedInspected.status, 409, 'inspected return with restocked units must block rejection');

    // Deterministic 400 preserves HTTP 400 and marks refund failed
    const rzp400 = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: online2Order.id, mode: 'razorpay', method: 'razorpay', amount: 50, idempotencyKey: `qa-online-400-${Date.now()}` }
    });
    assert.equal(rzp400.status, 400, 'deterministic Razorpay 400 must preserve upstream 400 status');
    const ledgerAfter400 = await call('/admin/refunds', { token: adminToken });
    const failed400Record = ledgerAfter400.payload.refunds.find((r) => r.orderId === online2Order.id && r.status === 'failed');
    assert.ok(failed400Record, 'deterministic 400 must persist failed refund record');

    // Uncertain 504 -> verifyOnly confirms absence -> Mark Failed allowed ONLY after verification
    const absentKey = `qa-online-absent-${Date.now()}`;
    const rzpAbsent = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: online2Order.id, mode: 'razorpay', method: 'razorpay', amount: 60, idempotencyKey: absentKey }
    });
    assert.equal(rzpAbsent.status, 502);
    const ledgerAbsent = await call('/admin/refunds', { token: adminToken });
    const unverifiedRec = ledgerAbsent.payload.refunds.find((r) => r.idempotencyKey === absentKey);
    assert.ok(unverifiedRec);
    const verifyOnlyRes = await call(`/admin/refunds/${encodeURIComponent(unverifiedRec.id)}/sync?verifyOnly=true`, {
      token: adminToken, method: 'POST', body: { verifyOnly: true }
    });
    assert.equal(verifyOnlyRes.status, 200, JSON.stringify(verifyOnlyRes.payload));
    assert.equal(verifyOnlyRes.payload.verifiedAbsent, true);
    assert.equal(verifyOnlyRes.payload.refund.status, 'processing');

    const markAbsentFailed = await call(`/admin/refunds/${encodeURIComponent(unverifiedRec.id)}`, {
      token: adminToken, method: 'PATCH', body: { status: 'failed', notes: 'Confirmed absent on Razorpay' }
    });
    assert.equal(markAbsentFailed.status, 200, JSON.stringify(markAbsentFailed.payload));
    assert.equal(markAbsentFailed.payload.refund.status, 'failed');
    assert.equal(markAbsentFailed.payload.refund.gatewayStatus, 'confirmed_absent');

    // Unlinked same-amount ambiguity guard (409 on /sync AND 409 on Mark Failed)
    const unlinkedKey = `qa-ambiguous-unlinked-${Date.now()}`;
    const unlinkedRes = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: online2Order.id, mode: 'razorpay', method: 'razorpay', amount: 75, idempotencyKey: unlinkedKey }
    });
    assert.equal(unlinkedRes.status, 502);
    const ledgerUnlinked = await call('/admin/refunds', { token: adminToken });
    const unlinkedRec = ledgerUnlinked.payload.refunds.find((r) => r.idempotencyKey === unlinkedKey);
    const blockedFailWhenPresent = await call(`/admin/refunds/${encodeURIComponent(unlinkedRec.id)}`, {
      token: adminToken, method: 'PATCH', body: { status: 'failed', notes: 'Must fail because gateway refund exists' }
    });
    assert.equal(blockedFailWhenPresent.status, 409, 'must block closing unconfirmed refund as failed when gateway already has a matching/unlinked refund');
    const ambiguousSync = await call(`/admin/refunds/${encodeURIComponent(unlinkedRec.id)}/sync`, {
      token: adminToken, method: 'POST', body: {}
    });
    assert.equal(ambiguousSync.status, 409, 'unlinked same-amount gateway refund must halt sync for admin reconciliation');

    // External unmatched Razorpay webhook (refund.created) + reconcile endpoint
    const extWebhookBody = JSON.stringify({
      event: 'refund.created',
      payload: { refund: { entity: { id: 'rfnd_ext_qa_999', payment_id: 'pay_qa_audit_online_2', amount: 12000, currency: 'INR', status: 'processed', notes: {} } } }
    });
    const extSig = createHmac('sha256', 'qa-webhook-secret').update(extWebhookBody).digest('hex');
    const extHookRes = await fetch(`${baseUrl}/webhooks/razorpay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': extSig },
      body: extWebhookBody
    });
    assert.equal(extHookRes.status, 200);
    const ledgerWithExt = await call('/admin/refunds', { token: adminToken });
    assert.ok(ledgerWithExt.payload.unmatchedGatewayRefunds.some((u) => u.id === 'rfnd_ext_qa_999'), 'unmatched external Razorpay refund should be stored for reconciliation');

    const reconcileExtRes = await call('/admin/refunds/unmatched/rfnd_ext_qa_999/reconcile', {
      token: adminToken, method: 'POST', body: { orderId: online2Order.id }
    });
    assert.equal(reconcileExtRes.status, 200, JSON.stringify(reconcileExtRes.payload));
    assert.equal(reconcileExtRes.payload.refund.status, 'successful');

    // 6. Cancelled paid order alert + Analytics & Customer net spend include Partially Refunded / Refunded
    await call('/cart/items', { token: onlineCustomerToken, method: 'POST', body: { productId: onlineProduct.id, quantity: 1 } });
    const paidCancelRes = await call('/orders', {
      token: onlineCustomerToken, method: 'POST',
      body: {
        address: { id: 'qa-online-addr-3', fullName: 'Online QA Customer', phone: '9876543211', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-paid-cancel-${Date.now()}`
      }
    });
    assert.equal(paidCancelRes.status, 201);
    const paidCancelOrder = paidCancelRes.payload.order;
    await waitForNotificationsSettled();
    const cancelDb = new DatabaseSync(databasePath);
    const cancelRow = cancelDb.prepare('SELECT data_json FROM orders WHERE id = ?').get(paidCancelOrder.id);
    const cancelJson = JSON.parse(cancelRow.data_json);
    cancelJson.paymentMethod = 'UPI';
    cancelJson.paymentStatus = 'Paid';
    cancelJson.paymentId = 'pay_qa_cancel_alert';
    cancelDb.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(cancelJson), paidCancelOrder.id);
    cancelDb.close();
    assert.equal((await call(`/orders/${encodeURIComponent(paidCancelOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status: 'cancelled' } })).status, 200);
    const adminNotifs = await call('/admin/notifications', { token: adminToken });
    assert.ok(adminNotifs.payload.notifications.some((n) => n.message.includes(paidCancelOrder.id) && /refund/i.test(n.message)), 'cancelling a paid order should raise an admin refund alert');

    const analyticsRes = await call('/admin/analytics?range=all', { token: adminToken });
    assert.equal(analyticsRes.status, 200);
    assert.ok(analyticsRes.payload.kpis.completedRefunds > 0);
    assert.ok(analyticsRes.payload.kpis.collectedRevenue >= analyticsRes.payload.kpis.completedRefunds, 'collectedRevenue must include Partially Refunded & Refunded orders');
    assert.equal(analyticsRes.payload.kpis.netCollectedRevenue, Math.round((analyticsRes.payload.kpis.collectedRevenue - analyticsRes.payload.kpis.completedRefunds) * 100) / 100);
  } finally {
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await Promise.race([
        new Promise((resolveExit) => server.once('exit', resolveExit)),
        delay(5000)
      ]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    if (gatewayServer?.listening) await new Promise((resolveClose) => gatewayServer.close(resolveClose));
    for (const suffix of ['', '-shm', '-wal']) {
      const path = `${databasePath}${suffix}`;
      if (existsSync(path)) rmSync(path, { force: true });
    }
    if (existsSync(qaPreload)) rmSync(qaPreload, { force: true });
  }
});

test('simulated razorpay refund lifecycle and rollback reconciliation', async () => {
  const simDbPath = join(projectRoot, 'data', 'isolated-test', `returns-sim-${process.pid}-${Date.now()}.sqlite`);
  const simPreload = join(tmpdir(), `tsx-sim-preload-${process.pid}.cjs`);
  const simPort = 32000 + Math.floor(Math.random() * 20000);
  const simBase = `http://127.0.0.1:${simPort}/api`;
  let server;
  let serverOutput = '';
  try {
    writeFileSync(simPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    server = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${simPreload}`].filter(Boolean).join(' '),
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        RAZORPAY_MODE: 'test',
        DATABASE_PATH: simDbPath,
        ADMIN_EMAIL: 'sim-admin@vyora.invalid',
        PORT: String(simPort),
        API_PORT: String(simPort)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    server.stdout.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });
    server.stderr.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });

    let ready = false;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (server.exitCode !== null) break;
      try {
        const response = await fetch(`${simBase}/health`);
        if (response.ok) { ready = true; break; }
      } catch { /* booting */ }
      await delay(250);
    }
    assert.ok(ready, `Simulated mode server failed to boot.\n${serverOutput}`);

    const call = async (path, { token, method = 'GET', body } = {}) => {
      const response = await fetch(`${simBase}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, payload: await response.json() };
    };

    const adminRes = await call('/auth/signup', { method: 'POST', body: { name: 'Sim Admin', email: 'sim-admin@vyora.invalid', password: 'QA-only-password-123!' } });
    const custRes = await call('/auth/signup', { method: 'POST', body: { name: 'Sim Customer', email: 'sim-customer@vyora.invalid', phone: '9988776655', password: 'QA-only-password-123!' } });
    const adminToken = adminRes.payload.sessionToken;
    const custToken = custRes.payload.sessionToken;

    const prods = (await call('/products', { token: custToken })).payload.filter((p) => p.isActive && p.stockQuantity > 2);
    await call('/cart/items', { token: custToken, method: 'POST', body: { productId: prods[0].id, quantity: 1 } });
    const ordRes = await call('/orders', {
      token: custToken, method: 'POST',
      body: {
        address: { id: 'sim-addr', fullName: 'Sim Customer', phone: '9988776655', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'Sim St', type: 'Home', isDefault: true },
        paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `sim-ord-${Date.now()}`
      }
    });
    const order = ordRes.payload.order;
    {
      const settleUntil = Date.now() + 5000;
      let queued = [];
      while (Date.now() < settleUntil) {
        const history = await call('/admin/notification-deliveries?limit=200', { token: adminToken });
        assert.equal(history.status, 200, JSON.stringify(history.payload));
        queued = history.payload.deliveries.filter((entry) => entry.status === 'queued');
        if (queued.length === 0) break;
        await delay(25);
      }
      assert.equal(queued.length, 0, `Timed out waiting for queued simulated notifications to settle: ${JSON.stringify(queued)}`);
    }
    const db = new DatabaseSync(simDbPath);
    const row = db.prepare('SELECT data_json FROM orders WHERE id = ?').get(order.id);
    const data = JSON.parse(row.data_json);
    data.paymentMethod = 'Card';
    data.paymentStatus = 'Paid';
    data.paymentId = 'pay_sim_lifecycle_01';
    db.prepare('UPDATE orders SET data_json = ? WHERE id = ?').run(JSON.stringify(data), order.id);

    // Insert a pending rollback refund record for reconciliation test
    const rbId = `RB-${Date.now()}`;
    db.prepare(`
      INSERT INTO payment_rollback_refunds (id, razorpay_order_id, payment_id, user_id, amount_paise, idempotency_key, status, gateway_refund_id, last_error, created_at, updated_at)
      VALUES (?, 'order_sim_rb_1', 'pay_sim_rb_01', ?, 15000, ?, 'processing', '', 'Simulated lost rollback', ?, ?)
    `).run(rbId, custRes.payload.user.id, `rb-idem-${Date.now()}`, new Date().toISOString(), new Date().toISOString());
    db.close();

    // simulate_400
    const s400 = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: order.id, mode: 'razorpay', method: 'razorpay', amount: 50, notes: 'simulate_400 test', idempotencyKey: `sim-400-${Date.now()}` }
    });
    assert.equal(s400.status, 400, `${JSON.stringify(s400.payload)}\nSERVER:${serverOutput.slice(-1500)}`);

    // simulate_fail stays failed
    const sFail = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: order.id, mode: 'razorpay', method: 'razorpay', amount: 50, notes: 'simulate_fail test', idempotencyKey: `sim-fail-${Date.now()}` }
    });
    assert.equal(sFail.status, 201);
    assert.equal(sFail.payload.refund.status, 'failed');
    const syncFail = await call(`/admin/refunds/${encodeURIComponent(sFail.payload.refund.id)}/sync`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(syncFail.status, 200);
    assert.equal(syncFail.payload.refund.status, 'failed', 'simulate_fail must remain failed after sync');

    // simulate_pending remains pending until simulateAdvance: 'processed'
    const sPending = await call('/admin/refunds', {
      token: adminToken, method: 'POST',
      body: { orderId: order.id, mode: 'razorpay', method: 'razorpay', amount: 100, notes: 'simulate_pending test', idempotencyKey: `sim-pend-${Date.now()}` }
    });
    assert.equal(sPending.status, 201);
    assert.equal(sPending.payload.refund.status, 'processing');
    const syncStillPending = await call(`/admin/refunds/${encodeURIComponent(sPending.payload.refund.id)}/sync`, { token: adminToken, method: 'POST', body: {} });
    assert.equal(syncStillPending.status, 200);
    assert.equal(syncStillPending.payload.refund.status, 'processing', 'simulate_pending must remain pending on normal sync');

    const advanceProcessed = await call(`/admin/refunds/${encodeURIComponent(sPending.payload.refund.id)}/sync`, {
      token: adminToken, method: 'POST', body: { simulateAdvance: 'processed' }
    });
    assert.equal(advanceProcessed.status, 200);
    assert.equal(advanceProcessed.payload.refund.status, 'successful', 'simulateAdvance: processed must settle the simulated pending refund');

    // Rollback refund reconciliation
    const rbSync = await call(`/admin/refunds/rollbacks/${encodeURIComponent(rbId)}/reconcile`, {
      token: adminToken, method: 'POST', body: {}
    });
    assert.equal(rbSync.status, 200, JSON.stringify(rbSync.payload));
    assert.equal(rbSync.payload.rollbackRefund.status, 'refunded');
  } finally {
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await Promise.race([
        new Promise((resolveExit) => server.once('exit', resolveExit)),
        delay(5000)
      ]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    for (const suffix of ['', '-shm', '-wal']) {
      const path = `${simDbPath}${suffix}`;
      if (existsSync(path)) rmSync(path, { force: true });
    }
    if (existsSync(simPreload)) rmSync(simPreload, { force: true });
  }
});
