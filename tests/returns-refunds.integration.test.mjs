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
        if (idempotencyKey.startsWith('qa-online-retry-') && gatewayRequests.filter((entry) => entry.idempotencyKey === idempotencyKey).length === 1) {
          return send(502, { error: { description: 'Simulated request lost before gateway acceptance' } });
        }
        let refund = gatewayRefunds.get(idempotencyKey);
        if (!refund) {
          refund = {
            id: `rfnd_qa_${gatewayRefunds.size + 1}`,
            payment_id: decodeURIComponent(refundPost[1]),
            amount: body.amount,
            status: idempotencyKey.startsWith('qa-online-failed-') ? 'failed' : 'pending',
            notes: body.notes || {}
          };
          gatewayRefunds.set(idempotencyKey, refund);
        }
        if (idempotencyKey === uncertainGatewayKey && gatewayRequests.filter((entry) => entry.idempotencyKey === idempotencyKey).length === 1) {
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
        await delay(80);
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
        VYORA_TEST_RAZORPAY_MOCK_URL: `http://127.0.0.1:${gatewayAddress.port}/v1`,
        RAZORPAY_WEBHOOK_SECRET: 'qa-webhook-secret',
        WHATSAPP_APP_SECRET: 'qa-whatsapp-app-secret',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'qa-whatsapp-verify-token',
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/email`,
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/whatsapp`,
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
    const otherCustomerToken = await signup('Other Customer', 'qa-other@vyora.invalid');
    const onlineCustomerToken = await signup('Online QA Customer', 'qa-online@vyora.invalid', '9876543211');
    const demoLogin = await call('/auth/login', { method: 'POST', body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' } });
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
    const catalog = await call('/products');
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
    const submittedEmail = await waitForDelivery('return_requested', 'customer', 'email', 'sent');
    assert.match(submittedEmail.recipient, /^qa\*\*\*/);
    await waitForDelivery('admin_new_return', 'admin', 'email', 'sent');
    const requestHistory = await call('/admin/notification-deliveries', { token: adminToken });
    assert.ok(requestHistory.payload.deliveries.some((entry) => entry.eventType === 'return_requested' && entry.channel === 'whatsapp' && entry.status === 'disabled'), 'disabled WhatsApp channel should be explicit in history');
    const reenabledSettings = { ...disabledRequestEvent, whatsappEnabled: true, events: { ...disabledRequestEvent.events, return_requested: true } };
    assert.equal((await call('/admin/notification-settings', { token: adminToken, method: 'PUT', body: { settings: reenabledSettings } })).status, 200);
    assert.ok(capturedEmails.some((entry) => entry.to === 'qa-customer@vyora.invalid' && entry.text.includes(`Order ID: ${order.id}`) && entry.text.includes(`Return ID: ${returnRequest.id}`) && entry.text.includes('Refund amount: ₹') && entry.text.includes('Current status: pending')), 'customer email should include order, return, amount and status');
    assert.ok(capturedEmails.some((entry) => entry.to === 'demo.admin@vyora.local' || entry.to === 'qa-admin@vyora.invalid'), 'new return should notify an authorized admin address');

    const deniedRead = await call(`/returns/${encodeURIComponent(returnRequest.id)}`, { token: otherCustomerToken });
    assert.equal(deniedRead.status, 404, 'another customer must not read this return');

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
    assert.ok(capturedWhatsApp.some((entry) => entry.to === '9876543210' && entry.template?.name === 'qa_return_approved'), 'return approval should use the mocked WhatsApp template path');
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
    const inventoryAfterInspection = await call('/products');
    assert.equal(inventoryAfterInspection.payload.find((product) => product.id === returnedProducts[0].id).stockQuantity, returnedProducts[0].stockQuantity, 'restock must restore exactly one sold unit');
    assert.equal(inventoryAfterInspection.payload.find((product) => product.id === returnedProducts[1].id).stockQuantity, returnedProducts[1].stockQuantity - 1, 'non-restockable return units must not increase inventory');
    const duplicateStockInspection = await call(`/admin/returns/${encodeURIComponent(returnRequest.id)}/inspect`, {
      token: adminToken, method: 'POST', body: { items: inspectionLines }
    });
    assert.equal(duplicateStockInspection.status, 409, 're-inspection must not restock units twice');
    const inventoryAfterRetry = await call('/products');
    assert.equal(inventoryAfterRetry.payload.find((product) => product.id === returnedProducts[0].id).stockQuantity, returnedProducts[0].stockQuantity, 'rejected re-inspection must leave stock unchanged');

    const rejectedCustomerToken = await signup('Rejected QA Customer', 'qa-rejected@vyora.invalid', '9876543212');
    await call('/cart/items', { token: rejectedCustomerToken, method: 'POST', body: { productId: returnedProducts[0].id, quantity: 1 } });
    const rejectedOrderResult = await call('/orders', { token: rejectedCustomerToken, method: 'POST', body: { address: { id: 'qa-reject-address', fullName: 'Rejected QA Customer', phone: '9876543212', pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'QA Street', type: 'Home', isDefault: true }, paymentMethod: 'COD', deliverySpeed: 'standard', idempotencyKey: `qa-rejected-order-${Date.now()}` } });
    assert.equal(rejectedOrderResult.status, 201, JSON.stringify(rejectedOrderResult.payload));
    const rejectedOrder = rejectedOrderResult.payload.order;
    for (const status of ['processing', 'shipped', 'delivered']) assert.equal((await call(`/orders/${encodeURIComponent(rejectedOrder.id)}/status`, { token: adminToken, method: 'PATCH', body: { status } })).status, 200);
    // Legacy delivered orders without any verifiable delivery timestamp must fail closed.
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
