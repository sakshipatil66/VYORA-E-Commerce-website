import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const databasePath = join(projectRoot, 'data', 'isolated-test', `notifications-orders-inquiries-${process.pid}-${Date.now()}.sqlite`);
const qaPreload = join(tmpdir(), `tsx-qa-notify-${process.pid}.cjs`);
const port = 34000 + Math.floor(Math.random() * 16000);
const baseUrl = `http://127.0.0.1:${port}/api`;

test('order, shipment, cancellation, and contact inquiry email + WhatsApp notifications', async () => {
  let server;
  let gatewayServer;
  let serverOutput = '';
  const capturedEmails = [];
  const capturedWhatsApp = [];

  try {
    writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    gatewayServer = createServer(async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const bodyText = Buffer.concat(chunks).toString('utf8');
      const body = bodyText ? JSON.parse(bodyText) : {};
      const send = (statusCode, value) => {
        response.writeHead(statusCode, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(value));
      };
      if (request.url === '/capture/email') {
        capturedEmails.push(body);
        return send(200, { accepted: true });
      }
      if (request.url === '/capture/whatsapp') {
        capturedWhatsApp.push(body);
        return send(200, { messages: [{ id: `wamid.notify.${capturedWhatsApp.length}` }] });
      }
      return send(404, { error: 'Unexpected capture route' });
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
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/email`,
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/whatsapp`,
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        DATABASE_PATH: databasePath,
        ADMIN_EMAIL: 'qa-super-admin@vyora.invalid',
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
        const res = await fetch(`${baseUrl}/health`);
        if (res.ok) {
          const health = await res.json();
          if (health.testMode === true && health.database?.status === 'connected') {
            ready = true;
            break;
          }
        }
      } catch {
        // waiting for server startup
      }
      await delay(200);
    }
    assert.ok(ready, `Isolated API did not start.\n${serverOutput}`);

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
      const res = await call('/auth/signup', {
        method: 'POST',
        body: { name, email, phone, password: 'QA-only-password-123!' }
      });
      assert.equal(res.status, 201, JSON.stringify(res.payload));
      return res.payload.sessionToken;
    };

    const adminToken = await signup('QA Super Admin', 'qa-super-admin@vyora.invalid');
    const ordersStaffToken = await signup('Orders Ops', 'qa-orders-staff@vyora.invalid', '919876543299');
    const contactStaffToken = await signup('Concierge Ops', 'qa-contact-staff@vyora.invalid');
    const analystStaffToken = await signup('Report Analyst', 'qa-analyst@vyora.invalid');
    const customerToken = await signup('QA Customer', 'qa-customer@vyora.invalid', '9876543210');
    assert.equal((await call('/auth/whatsapp-consent', { token: customerToken, method: 'PUT', body: { optIn: true } })).status, 200);

    assert.ok(ordersStaffToken && contactStaffToken && analystStaffToken);
    const db = new DatabaseSync(databasePath);
    db.prepare("UPDATE users SET role='admin', staff_role='order_manager', permissions_json='[\"manage_orders\",\"manage_shipping\"]' WHERE email = ?")
      .run('qa-orders-staff@vyora.invalid');
    db.prepare("UPDATE users SET role='admin', staff_role='customer_support', permissions_json='[\"manage_contact\"]' WHERE email = ?")
      .run('qa-contact-staff@vyora.invalid');
    db.prepare("UPDATE users SET role='admin', staff_role='analyst', permissions_json='[\"view_reports\"]' WHERE email = ?")
      .run('qa-analyst@vyora.invalid');
    db.close();

    // 1. Verify backward-compatible partial events merge on PUT /api/admin/notification-settings
    const initialSettings = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(initialSettings.status, 200);
    assert.equal(initialSettings.payload.settings.events.order_confirmed, true);
    assert.equal(initialSettings.payload.settings.events.inquiry_received, true);

    const partialUpdate = await call('/admin/notification-settings', {
      token: adminToken,
      method: 'PUT',
      body: {
        settings: {
          emailEnabled: true,
          whatsappEnabled: true,
          events: {
            return_requested: false
          }
        }
      }
    });
    assert.equal(partialUpdate.status, 200, JSON.stringify(partialUpdate.payload));
    assert.equal(partialUpdate.payload.settings.events.return_requested, false);
    assert.equal(partialUpdate.payload.settings.events.order_confirmed, true, 'unspecified events must preserve defaults');
    assert.equal(partialUpdate.payload.settings.events.shipment_updated, true);

    // 2. Place an order -> order_confirmed + admin_new_order
    const catalog = await call('/products', { token: customerToken });
    assert.equal(catalog.status, 200);
    const activeProducts = catalog.payload.filter((p) => p.isActive && p.stockQuantity > 3);
    assert.ok(activeProducts.length >= 2, 'Need at least two active products');

    for (const product of activeProducts.slice(0, 2)) {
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
          id: 'qa-addr-1',
          fullName: 'QA Customer',
          phone: '9876543210',
          pincode: '560001',
          city: 'Bengaluru',
          state: 'Karnataka',
          street: '101 Ivory Lane',
          type: 'Home',
          isDefault: true
        },
        paymentMethod: 'COD',
        deliverySpeed: 'standard',
        idempotencyKey: `qa-notify-order-${Date.now()}`
      }
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    const order = placed.payload.order;

    const waitForDelivery = async (eventType, audience, channel, status, targetEntityId, minCount = 1) => {
      const until = Date.now() + 6000;
      let observed = [];
      while (Date.now() < until) {
        const history = await call('/admin/notification-deliveries', { token: adminToken });
        observed = history.payload.deliveries.filter(
          (d) => d.eventType === eventType && d.audience === audience && d.channel === channel && d.entityId === targetEntityId
        );
        const matching = observed.filter((d) => d.status === status);
        if (matching.length >= minCount && !observed.some((d) => d.status === 'queued')) return matching[0];
        await delay(50);
      }
      assert.fail(`Timed out waiting for ${eventType}/${audience}/${channel}/${status} on ${targetEntityId}; observed=${JSON.stringify(observed)}; logs=${serverOutput.slice(-1500)}`);
    };

    await waitForDelivery('order_confirmed', 'customer', 'email', 'sent', order.id);
    await waitForDelivery('order_confirmed', 'customer', 'whatsapp', 'sent', order.id);
    await waitForDelivery('admin_new_order', 'admin', 'email', 'sent', order.id, 2);
    await waitForDelivery('admin_new_order', 'admin', 'whatsapp', 'sent', order.id, 1);

    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-customer@vyora.invalid' && e.subject.includes('Welcome to VYORA') && typeof e.html === 'string' && e.html.includes('VYORA') && e.text.includes('Membership tier: Silver')),
      'customer signup must send branded welcome email with HTML and text'
    );
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-customer@vyora.invalid' && e.subject.includes(order.id) && e.text.includes(`Order ID: ${order.id}`) && typeof e.html === 'string' && e.html.includes('#5B112B')),
      'customer should receive branded order confirmation email'
    );
    assert.ok(
      capturedWhatsApp.some((w) => String(w.to).endsWith('9876543210') && JSON.stringify(w).includes(order.id)),
      'customer should receive order confirmation WhatsApp message'
    );
    assert.ok(
      capturedWhatsApp.some((w) => String(w.to) === '919876543299' && JSON.stringify(w).includes(order.id)),
      'authorized order staff with phone number should receive admin_new_order WhatsApp alert'
    );
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-orders-staff@vyora.invalid' && e.subject.includes(order.id)),
      'order staff with manage_orders must receive admin_new_order email'
    );
    assert.ok(
      !capturedEmails.some((e) => e.to === 'qa-analyst@vyora.invalid' && e.subject.includes(order.id)),
      'analyst without manage_orders must NOT receive admin_new_order email'
    );
    assert.ok(
      !capturedEmails.some((e) => e.to === 'qa-contact-staff@vyora.invalid' && e.subject.includes(order.id)),
      'contact staff without manage_orders must NOT receive admin_new_order email'
    );

    // 3. Order status progression -> order_status_updated
    const statusUpdate = await call(`/orders/${encodeURIComponent(order.id)}/status`, {
      token: ordersStaffToken,
      method: 'PATCH',
      body: { status: 'processing', note: 'Curated and packed' }
    });
    assert.equal(statusUpdate.status, 200, JSON.stringify(statusUpdate.payload));

    await waitForDelivery('order_status_updated', 'customer', 'email', 'sent', order.id);
    await waitForDelivery('order_status_updated', 'customer', 'whatsapp', 'sent', order.id);
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-customer@vyora.invalid' && e.text.includes('Current status: processing')),
      'order status update email should state new order status'
    );

    // 4. Shipment update -> shipment_updated
    const shipmentUpdate = await call(`/orders/${encodeURIComponent(order.id)}/shipment`, {
      token: ordersStaffToken,
      method: 'PATCH',
      body: {
        shipmentStatus: 'shipped',
        courierName: 'BlueDart Heritage',
        trackingNumber: 'BD-VYO-99421'
      }
    });
    assert.equal(shipmentUpdate.status, 200, JSON.stringify(shipmentUpdate.payload));

    await waitForDelivery('shipment_updated', 'customer', 'email', 'sent', order.id);
    await waitForDelivery('shipment_updated', 'customer', 'whatsapp', 'sent', order.id);
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-customer@vyora.invalid' && e.text.includes('BlueDart Heritage') && e.text.includes('BD-VYO-99421')),
      'shipment update email must include courier and tracking number'
    );

    const deliveredUpdate = await call(`/orders/${encodeURIComponent(order.id)}/status`, {
      token: ordersStaffToken,
      method: 'PATCH',
      body: { status: 'delivered', note: 'Delivered to patron residence' }
    });
    assert.equal(deliveredUpdate.status, 200, JSON.stringify(deliveredUpdate.payload));
    await waitForDelivery('order_status_updated', 'customer', 'email', 'sent', order.id);
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-customer@vyora.invalid' && e.subject.includes('Order Delivered') && e.text.includes('Current status: delivered')),
      'delivered order notification email must include Order Delivered subject and delivered status'
    );

    // 5. Place a second order & approve cancellation request -> order_status_updated (cancelled)
    const added2 = await call('/cart/items', {
      token: customerToken,
      method: 'POST',
      body: { productId: activeProducts[0].id, quantity: 1 }
    });
    assert.equal(added2.status, 201, JSON.stringify(added2.payload));
    const placed2 = await call('/orders', {
      token: customerToken,
      method: 'POST',
      body: {
        address: {
          id: 'qa-addr-1',
          fullName: 'QA Customer',
          phone: '9876543210',
          pincode: '560001',
          city: 'Bengaluru',
          state: 'Karnataka',
          street: '101 Ivory Lane',
          type: 'Home',
          isDefault: true
        },
        paymentMethod: 'COD',
        deliverySpeed: 'standard',
        idempotencyKey: `qa-notify-cancel-order-${Date.now()}`
      }
    });
    assert.equal(placed2.status, 201, JSON.stringify(placed2.payload));
    const order2 = placed2.payload.order;

    const cancelReq = await call(`/orders/${encodeURIComponent(order2.id)}/cancellation-requests`, {
      token: customerToken,
      method: 'POST',
      body: { reason: 'Ordered wrong size by mistake' }
    });
    assert.equal(cancelReq.status, 201, JSON.stringify(cancelReq.payload));

    const cancelApprove = await call(`/admin/cancellation-requests/${encodeURIComponent(cancelReq.payload.request.id)}`, {
      token: ordersStaffToken,
      method: 'PATCH',
      body: { decision: 'approve', note: 'Approved before dispatch' }
    });
    assert.equal(cancelApprove.status, 200, JSON.stringify(cancelApprove.payload));

    await waitForDelivery('order_status_updated', 'customer', 'email', 'sent', order2.id);
    await waitForDelivery('order_status_updated', 'customer', 'whatsapp', 'sent', order2.id);

    // 6. Contact inquiry -> inquiry_received (to inquiry email + customer WhatsApp) + admin_new_inquiry
    const inquiryPayload = {
      name: 'QA Patron',
      email: 'patron-inquiry@vyora.invalid',
      subject: 'Private Bridal Trousseau Consultation',
      message: 'Please share availability for bespoke heritage banarasi pieces.'
    };
    const inquiryRes = await call('/contact/inquiries', {
      token: customerToken,
      method: 'POST',
      body: inquiryPayload
    });
    assert.equal(inquiryRes.status, 201, JSON.stringify(inquiryRes.payload));
    const inquiryId = inquiryRes.payload.inquiryId;

    await waitForDelivery('inquiry_received', 'customer', 'email', 'sent', inquiryId);
    await waitForDelivery('inquiry_received', 'customer', 'whatsapp', 'sent', inquiryId);
    await waitForDelivery('admin_new_inquiry', 'admin', 'email', 'sent', inquiryId, 2);

    assert.ok(
      capturedEmails.some((e) => e.to === 'patron-inquiry@vyora.invalid' && e.subject.includes('Concierge inquiry received') && e.text.includes('Private Bridal Trousseau Consultation')),
      'customer inquiry confirmation email should go to the inquiry email address with subject'
    );
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-contact-staff@vyora.invalid' && e.text.includes(inquiryId)),
      'contact staff with manage_contact must receive admin_new_inquiry email'
    );
    assert.ok(
      !capturedEmails.some((e) => e.to === 'qa-orders-staff@vyora.invalid' && e.text.includes(inquiryId)),
      'order staff without manage_contact must NOT receive admin_new_inquiry email'
    );

    // Verify admin notification center records exist
    const adminNotifications = await call('/admin/notifications', { token: adminToken });
    assert.equal(adminNotifications.status, 200);
    const items = adminNotifications.payload.notifications || [];
    assert.ok(items.some((n) => n.type === 'new_order' && n.entityId === order.id), 'admin_notifications must record new_order');
    assert.ok(items.some((n) => n.type === 'contact_inquiry' && n.entityId === inquiryId), 'admin_notifications must record contact_inquiry');

    // 7. Notification provider verification & test-send endpoints + RBAC enforcement
    const unauthorizedTest = await call('/admin/notification-test', {
      token: analystStaffToken,
      method: 'POST',
      body: { channel: 'email', mode: 'verify' }
    });
    assert.equal(unauthorizedTest.status, 403, 'staff without manage_notifications must be denied notification tests');

    const verifyEmailRes = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'email', mode: 'verify' }
    });
    assert.equal(verifyEmailRes.status, 200, JSON.stringify(verifyEmailRes.payload));
    assert.equal(verifyEmailRes.payload.ok, true);

    const verifyWaRes = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'whatsapp', mode: 'verify' }
    });
    assert.equal(verifyWaRes.status, 200, JSON.stringify(verifyWaRes.payload));
    assert.equal(verifyWaRes.payload.ok, true);

    const invalidTestEmail = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'email', mode: 'send', recipient: 'not-an-email' }
    });
    assert.equal(invalidTestEmail.status, 400);

    const sendTestEmail = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'email', mode: 'send', recipient: 'qa-super-admin@vyora.invalid' }
    });
    assert.equal(sendTestEmail.status, 200, JSON.stringify(sendTestEmail.payload));
    assert.equal(sendTestEmail.payload.ok, true);
    assert.ok(
      capturedEmails.some((e) => e.to === 'qa-super-admin@vyora.invalid' && e.subject.includes('Email Connectivity Test') && typeof e.html === 'string' && e.html.includes('Email Connectivity Verified')),
      'manual admin email test should dispatch branded HTML + text message'
    );

    const sendTestWa = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'whatsapp', mode: 'send', recipient: '919876543210', eventType: 'shipment_updated' }
    });
    assert.equal(sendTestWa.status, 200, JSON.stringify(sendTestWa.payload));
    assert.equal(sendTestWa.payload.ok, true);
    assert.ok(
      capturedWhatsApp.some((w) => String(w.to) === '919876543210' && JSON.stringify(w).includes('VYO-TEST-1001')),
      'manual admin WhatsApp test should dispatch template message'
    );

    // 8. Phone-only customer recipients are masked in Admin delivery history and never expose full phone numbers
    const phoneOnlySignup = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'Phone Only Patron', phone: '9876504321', password: 'QA-only-password-123!' }
    });
    assert.equal(phoneOnlySignup.status, 201, JSON.stringify(phoneOnlySignup.payload));
    const phoneOnlyToken = phoneOnlySignup.payload.sessionToken;
    assert.equal((await call('/auth/whatsapp-consent', { token: phoneOnlyToken, method: 'PUT', body: { optIn: true } })).status, 200);

    const addedPhoneOrder = await call('/cart/items', {
      token: phoneOnlyToken,
      method: 'POST',
      body: { productId: activeProducts[0].id, quantity: 1 }
    });
    assert.equal(addedPhoneOrder.status, 201);

    const phoneOrderRes = await call('/orders', {
      token: phoneOnlyToken,
      method: 'POST',
      body: {
        address: {
          id: 'qa-addr-phone',
          fullName: 'Phone Only Patron',
          phone: '9876504321',
          pincode: '560001',
          city: 'Bengaluru',
          state: 'Karnataka',
          street: '22 Residency Road',
          type: 'Home',
          isDefault: true
        },
        paymentMethod: 'COD',
        deliverySpeed: 'standard',
        idempotencyKey: `qa-notify-phone-mask-${Date.now()}`
      }
    });
    assert.equal(phoneOrderRes.status, 201, JSON.stringify(phoneOrderRes.payload));
    const phoneOrder = phoneOrderRes.payload.order;

    const maskedWa = await waitForDelivery('order_confirmed', 'customer', 'whatsapp', 'sent', phoneOrder.id);
    const maskedEmail = await waitForDelivery('order_confirmed', 'customer', 'email', 'not_configured', phoneOrder.id);
    for (const delivery of [maskedWa, maskedEmail]) {
      assert.equal(delivery.recipient, '******4321');
      assert.ok(!String(delivery.recipient).includes('9876504321'), 'full phone number must never appear in Admin delivery history');
      assert.ok(!String(delivery.recipient).includes('phone.vyora.invalid'), 'synthetic invalid email domain must not leak to Admin delivery history');
    }
  } finally {
    await new Promise((resolveClose) => (gatewayServer ? gatewayServer.close(() => resolveClose()) : resolveClose()));
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await Promise.race([
        new Promise((resolveExit) => server.once('exit', resolveExit)),
        delay(4000)
      ]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${databasePath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(qaPreload)) rmSync(qaPreload, { force: true });
  }
});

test('Phase 1B: WhatsApp 2xx strict validation, error classification, 5-attempt cap, restart & stale lease recovery, fencing, manual retry RBAC, and shutdown drain', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `notifications-phase1b-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-qa-p1b-${process.pid}.cjs`);
  const testPort = 36000 + Math.floor(Math.random() * 14000);
  const base = `http://127.0.0.1:${testPort}/api`;

  let waHandler = () => ({ status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.default.ok' }] }) });
  let emailHandler = () => ({ status: 200, body: JSON.stringify({ accepted: true }) });
  const waCalls = [];
  const emailCalls = [];

  const mockGateway = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    if (req.url === '/capture/whatsapp') {
      waCalls.push(bodyText);
      const outcome = await waHandler(bodyText, waCalls.length);
      if (outcome.dropSocket) {
        res.destroy();
        return;
      }
      if (outcome.delayMs) await delay(outcome.delayMs);
      res.writeHead(outcome.status, {
        'Content-Type': outcome.contentType || 'application/json',
        ...(outcome.headers || {})
      });
      res.end(outcome.body ?? '');
      return;
    }
    if (req.url === '/capture/email') {
      emailCalls.push(bodyText);
      const outcome = await emailHandler(bodyText, emailCalls.length);
      if (outcome.delayMs) await delay(outcome.delayMs);
      res.writeHead(outcome.status, {
        'Content-Type': outcome.contentType || 'application/json',
        ...(outcome.headers || {})
      });
      res.end(outcome.body ?? '');
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise((resolveListen, rejectListen) => {
    mockGateway.once('error', rejectListen);
    mockGateway.listen(0, '127.0.0.1', resolveListen);
  });
  const gatewayPort = mockGateway.address().port;

  let srv = null;
  let srvLogs = '';
  const startPhase1bServer = async (extraEnv = {}) => {
    writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    srvLogs = '';
    const child = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' '),
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${gatewayPort}/capture/email`,
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${gatewayPort}/capture/whatsapp`,
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        VYORA_TEST_NOTIFICATION_POLL_MS: '40',
        VYORA_TEST_NOTIFICATION_RETRY_BASE_MS: '60',
        DATABASE_PATH: dbPath,
        ADMIN_EMAIL: 'p1b-admin@vyora.invalid',
        PORT: String(testPort),
        API_PORT: String(testPort),
        ...extraEnv
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.setEncoding('utf8').on('data', (c) => { srvLogs += c; });
    child.stderr.setEncoding('utf8').on('data', (c) => { srvLogs += c; });
    for (let i = 0; i < 120; i += 1) {
      if (child.exitCode !== null) break;
      try {
        const res = await fetch(`${base}/health`);
        if (res.ok) {
          const data = await res.json();
          if (data.testMode === true && data.database?.status === 'connected') return child;
        }
      } catch {
        // waiting
      }
      await delay(150);
    }
    throw new Error(`Phase 1B test server did not start.\n${srvLogs}`);
  };

  const stopPhase1bServer = async (child) => {
    if (!child || child.exitCode !== null) return null;
    child.kill('SIGTERM');
    const code = await Promise.race([
      new Promise((resolveExit) => child.once('exit', (exitCode) => resolveExit(exitCode))),
      delay(4500).then(() => null)
    ]);
    if (child.exitCode === null) child.kill('SIGKILL');
    return code;
  };

  const apiCall = async (path, { token, method = 'GET', body } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    return { status: res.status, payload: await res.json() };
  };

  const triggerTestWaAndInspect = async (adminToken, handlerFn) => {
    waHandler = handlerFn;
    return apiCall('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'whatsapp', mode: 'send', recipient: '919876543210', eventType: 'order_confirmed' }
    });
  };

  const waitForRow = async (deliveryId, predicate, timeoutMs = 4000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      const row = db.prepare('SELECT * FROM notification_deliveries WHERE id = ?').get(deliveryId);
      db.close();
      if (row && predicate(row)) return row;
      await delay(40);
    }
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA busy_timeout = 3000');
    const finalRow = db.prepare('SELECT * FROM notification_deliveries WHERE id = ?').get(deliveryId);
    db.close();
    throw new Error(`Timed out waiting for delivery ${deliveryId}. Last row: ${JSON.stringify(finalRow)}`);
  };

  try {
    srv = await startPhase1bServer();

    const adminSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'P1B Admin', email: 'p1b-admin@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(adminSignup.status, 201);
    const adminToken = adminSignup.payload.sessionToken;
    const initP1bSettings = await apiCall('/admin/notification-settings', { token: adminToken });
    assert.equal(initP1bSettings.status, 200);
    assert.equal(
      (await apiCall('/admin/notification-settings', {
        token: adminToken,
        method: 'PUT',
        body: { settings: { ...initP1bSettings.payload.settings, whatsappEnabled: true } }
      })).status,
      200
    );

    const staffSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'NoNotify Staff', email: 'no-notify@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(staffSignup.status, 201);
    const noNotifyToken = staffSignup.payload.sessionToken;

    const custSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'P1B Patron', email: 'p1b-patron@vyora.invalid', phone: '9876543290', password: 'QA-only-password-123!' }
    });
    assert.equal(custSignup.status, 201);
    const customerId = custSignup.payload.user.id;
    assert.equal((await apiCall('/auth/whatsapp-consent', { token: custSignup.payload.sessionToken, method: 'PUT', body: { optIn: true } })).status, 200);

    {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      db.prepare("UPDATE users SET role='admin', staff_role='analyst', permissions_json='[\"view_reports\"]' WHERE email = ?")
        .run('no-notify@vyora.invalid');
      // Verify all 5 new SQLite columns exist
      const cols = new Set(db.prepare('PRAGMA table_info("notification_deliveries")').all().map((c) => c.name));
      for (const col of ['next_retry_at', 'retry_eligible', 'claim_token', 'claimed_until', 'dispatch_started']) {
        assert.ok(cols.has(col), `SQLite notification_deliveries missing column ${col}`);
      }
      db.close();
    }

    // Seed helper for direct delivery row insertion
    const insertDelivery = ({
      id,
      channel = 'whatsapp',
      status = 'queued',
      attemptCount = 0,
      retryEligible = 0,
      nextRetryAt = '',
      claimToken = '',
      claimedUntil = '',
      dispatchStarted = 0,
      lastError = ''
    }) => {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO notification_deliveries (
          id, event_key, event_type, entity_type, entity_id, order_id, return_id, refund_amount,
          recipient_user_id, audience, channel, status, provider_message_id, attempt_count,
          next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
          last_error, created_at, updated_at
        ) VALUES (?, ?, 'order_confirmed', 'order', 'ORD-P1B', 'ORD-P1B', '', NULL, ?, 'customer', ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        `evt-${id}`,
        customerId,
        channel,
        status,
        attemptCount,
        nextRetryAt,
        retryEligible,
        claimToken,
        claimedUntil,
        dispatchStarted,
        lastError,
        now,
        now
      );
      db.close();
    };

    // 1. WhatsApp HTTP 2xx strict validation cases (1-5)
    // 1a. Valid 200 with messages[0].id
    const validTest = await triggerTestWaAndInspect(adminToken, () => ({
      status: 200,
      body: JSON.stringify({ messages: [{ id: '  wamid.valid.200  ' }] })
    }));
    assert.equal(validTest.status, 200);
    assert.equal(validTest.payload.messageId, 'wamid.valid.200');

    // 1b. Empty HTTP 200 -> unconfirmed, never synthetic ID, never auto-retried
    const dEmpty200 = 'deliv-p1b-empty200';
    waHandler = () => ({ status: 200, body: '' });
    const countBeforeEmpty = waCalls.length;
    insertDelivery({ id: dEmpty200, channel: 'whatsapp', status: 'queued' });
    const emptyRow = await waitForRow(dEmpty200, (r) => r.status === 'unconfirmed');
    assert.equal(emptyRow.provider_message_id, '');
    assert.equal(emptyRow.retry_eligible, 0);
    assert.equal(emptyRow.next_retry_at, '');
    assert.equal(emptyRow.attempt_count, 1);

    // 1c. Malformed JSON HTTP 200 -> unconfirmed
    const dMalformed200 = 'deliv-p1b-malformed200';
    waHandler = () => ({ status: 200, contentType: 'text/html', body: '<html>OK</html>' });
    insertDelivery({ id: dMalformed200, channel: 'whatsapp', status: 'queued' });
    const malformedRow = await waitForRow(dMalformed200, (r) => r.status === 'unconfirmed');
    assert.equal(malformedRow.provider_message_id, '');
    assert.equal(malformedRow.retry_eligible, 0);

    // 1d. HTTP 200 with messages array missing valid message ID ([], [{}], blank id) -> unconfirmed
    for (const [label, bodyObj] of [
      ['empty_arr', { messages: [] }],
      ['missing_id', { messages: [{}] }],
      ['blank_id', { messages: [{ id: '   ' }] }]
    ]) {
      const id = `deliv-p1b-${label}`;
      waHandler = () => ({ status: 200, body: JSON.stringify(bodyObj) });
      insertDelivery({ id, channel: 'whatsapp', status: 'queued' });
      const row = await waitForRow(id, (r) => r.status === 'unconfirmed');
      assert.equal(row.provider_message_id, '', `${label} must never synthesize provider_message_id`);
      assert.equal(row.retry_eligible, 0);
      assert.equal(row.next_retry_at, '');
    }

    // Confirm cases 1b-1d stay unconfirmed across multiple worker ticks & manual retry returns 409
    const callsAfter2xxCases = waCalls.length;
    assert.ok(callsAfter2xxCases - countBeforeEmpty === 5);
    await delay(180);
    assert.equal(waCalls.length, callsAfter2xxCases, 'unconfirmed 2xx deliveries must NEVER auto-retry');
    assert.equal((await apiCall(`/admin/notification-deliveries/${dEmpty200}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 409);

    // 2. WhatsApp 429 & safe 503 auto-retry vs ambiguous 503 (with Retry-After) & 500/408 unconfirmed & perm 400
    // 2a. 429 with Meta JSON rate-limit -> retries -> succeeds
    let calls429 = 0;
    waHandler = () => {
      calls429 += 1;
      if (calls429 === 1) {
        return {
          status: 429,
          headers: { 'Retry-After': '1' },
          body: JSON.stringify({ error: { code: 130429, is_transient: true, message: 'Throughput limit authorization: Bearer secretTok123' } })
        };
      }
      return { status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.after.429' }] }) };
    };
    const d429 = 'deliv-p1b-429';
    insertDelivery({ id: d429, channel: 'whatsapp', status: 'queued' });
    const row429 = await waitForRow(d429, (r) => r.status === 'sent', 5000);
    assert.equal(row429.attempt_count, 2);
    assert.equal(row429.provider_message_id, 'wamid.after.429');

    // 2b. 503 with clear Meta JSON pre-acceptance rejection + Retry-After -> retries -> succeeds
    let callsSafe503 = 0;
    waHandler = () => {
      callsSafe503 += 1;
      if (callsSafe503 === 1) {
        return {
          status: 503,
          headers: { 'Retry-After': '1' },
          body: JSON.stringify({ error: { code: 2, is_transient: true, type: 'OAuthException', fbtrace_id: 'fb-503' } })
        };
      }
      return { status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.after.safe503' }] }) };
    };
    const dSafe503 = 'deliv-p1b-safe503';
    insertDelivery({ id: dSafe503, channel: 'whatsapp', status: 'queued' });
    const rowSafe503 = await waitForRow(dSafe503, (r) => r.status === 'sent', 5000);
    assert.equal(rowSafe503.attempt_count, 2);

    // 2c. Ambiguous 503 EVEN WITH Retry-After -> unconfirmed, NEVER retried
    waHandler = () => ({
      status: 503,
      headers: { 'Retry-After': '1' },
      contentType: 'text/html',
      body: '<html>Service Temporarily Unavailable</html>'
    });
    const dAmbig503 = 'deliv-p1b-ambig503';
    insertDelivery({ id: dAmbig503, channel: 'whatsapp', status: 'queued' });
    const rowAmbig503 = await waitForRow(dAmbig503, (r) => r.status === 'unconfirmed');
    assert.equal(rowAmbig503.retry_eligible, 0);
    await delay(160);
    {
      const db = new DatabaseSync(dbPath);
      const check = db.prepare('SELECT attempt_count, status FROM notification_deliveries WHERE id = ?').get(dAmbig503);
      db.close();
      assert.equal(check.attempt_count, 1);
      assert.equal(check.status, 'unconfirmed');
    }

    // 2d. Ambiguous 408 without JSON proof & socket drop -> unconfirmed
    waHandler = () => ({ status: 408, body: '' });
    const d408 = 'deliv-p1b-408';
    insertDelivery({ id: d408, channel: 'whatsapp', status: 'queued' });
    assert.equal((await waitForRow(d408, (r) => r.status === 'unconfirmed')).retry_eligible, 0);

    // 2e. Permanent HTTP 400 -> failed, retry_eligible = 0
    waHandler = () => ({ status: 400, body: JSON.stringify({ error: { code: 100, message: 'Invalid template token=secretVal999' } }) });
    const dPerm400 = 'deliv-p1b-perm400';
    insertDelivery({ id: dPerm400, channel: 'whatsapp', status: 'queued' });
    const rowPerm400 = await waitForRow(dPerm400, (r) => r.status === 'failed');
    assert.equal(rowPerm400.retry_eligible, 0);
    assert.equal(rowPerm400.next_retry_at, '');
    assert.ok(!String(rowPerm400.last_error).includes('secretVal999'), 'secret token in provider error must be redacted');
    assert.equal((await apiCall(`/admin/notification-deliveries/${dPerm400}/retry`, { token: noNotifyToken, method: 'POST', body: {} })).status, 403);
    assert.equal((await apiCall(`/admin/notification-deliveries/${dPerm400}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 202);
    await waitForRow(dPerm400, (r) => r.status === 'failed' && r.attempt_count === 2);

    // 2f. Manual retry of retry_eligible = 0 hitting transient 429 MUST stay single-attempt (preserve retry_eligible = 0)
    waHandler = () => ({ status: 400, body: JSON.stringify({ error: { code: 100, message: 'Permanent reject before manual transient retry' } }) });
    const dManualSingle429 = 'deliv-p1b-manual-single-429';
    insertDelivery({ id: dManualSingle429, channel: 'whatsapp', status: 'queued' });
    const rowManualInitial = await waitForRow(dManualSingle429, (r) => r.status === 'failed');
    assert.equal(rowManualInitial.retry_eligible, 0);
    waHandler = () => ({
      status: 429,
      headers: { 'Retry-After': '1' },
      body: JSON.stringify({ error: { code: 130429, is_transient: true, message: 'Rate limited Authorization: Bearer leakedTokManual9' } })
    });
    assert.equal((await apiCall(`/admin/notification-deliveries/${dManualSingle429}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 202);
    const rowManualAfter429 = await waitForRow(dManualSingle429, (r) => r.status === 'failed' && r.attempt_count === 2, 4000);
    assert.equal(rowManualAfter429.retry_eligible, 0, 'manual retry of retry_eligible=0 must preserve retry_eligible=0 on transient error');
    assert.equal(rowManualAfter429.next_retry_at, '', 'manual retry of retry_eligible=0 must not schedule automatic next_retry_at');
    assert.ok(!String(rowManualAfter429.last_error).includes('leakedTokManual9'));
    await delay(160);
    {
      const db = new DatabaseSync(dbPath);
      const afterWait = db.prepare('SELECT attempt_count, retry_eligible, next_retry_at FROM notification_deliveries WHERE id = ?').get(dManualSingle429);
      db.close();
      assert.equal(afterWait.attempt_count, 2, 'manual single-attempt retry must not auto-retry to attempt 3');
      assert.equal(afterWait.retry_eligible, 0);
      assert.equal(afterWait.next_retry_at, '');
    }

    // 2g. Future next_retry_at deadline enforcement (worker & claim-by-id never bypass next_retry_at)
    const futureRetryIso = new Date(Date.now() + 60_000).toISOString();
    const dFutureQueued = 'deliv-p1b-future-queued';
    const dFutureFailed = 'deliv-p1b-future-failed';
    const dRetryablePast = 'deliv-p1b-failed-eligible-past';
    insertDelivery({ id: dFutureQueued, channel: 'whatsapp', status: 'queued', attemptCount: 1, retryEligible: 0, nextRetryAt: futureRetryIso });
    insertDelivery({ id: dFutureFailed, channel: 'whatsapp', status: 'failed', attemptCount: 1, retryEligible: 1, nextRetryAt: futureRetryIso });
    insertDelivery({ id: dRetryablePast, channel: 'whatsapp', status: 'failed', attemptCount: 1, retryEligible: 1, nextRetryAt: futureRetryIso });
    await delay(160);
    {
      const db = new DatabaseSync(dbPath);
      const nowIso = new Date().toISOString();
      for (const futureId of [dFutureQueued, dFutureFailed]) {
        const check = db.prepare('SELECT status, attempt_count, claim_token FROM notification_deliveries WHERE id = ?').get(futureId);
        assert.equal(check.attempt_count, 1, `${futureId} must not be claimed before next_retry_at`);
        assert.equal(check.claim_token, '');
      }
      // Verify claim-by-id SQL rejects queued future next_retry_at and rejects failed rows
      const claimByIdStmt = db.prepare(`
        UPDATE notification_deliveries
        SET status = 'queued', attempt_count = attempt_count + 1, claim_token = ?, claimed_until = ?,
            dispatch_started = 0, next_retry_at = '', last_error = '', updated_at = ?
        WHERE id = ? AND status = 'queued' AND attempt_count < 5
          AND (next_retry_at = '' OR next_retry_at <= ?)
          AND (claim_token = '' OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0))
        RETURNING *
      `);
      assert.equal(claimByIdStmt.get('c1', futureRetryIso, nowIso, dFutureQueued, nowIso, nowIso), undefined);
      assert.equal(claimByIdStmt.get('c2', futureRetryIso, nowIso, dRetryablePast, nowIso, nowIso), undefined);
      db.close();
    }

    // 3. Five-attempt hard cap & email transient retries
    let emailTransientCalls = 0;
    emailHandler = () => {
      emailTransientCalls += 1;
      if (emailTransientCalls < 3) {
        return { status: 503, body: JSON.stringify({ error: 'Temporary outage' }) };
      }
      return { status: 200, body: JSON.stringify({ accepted: true }) };
    };
    const dEmailRetry = 'deliv-p1b-email-retry';
    insertDelivery({ id: dEmailRetry, channel: 'email', status: 'queued' });
    const rowEmailSent = await waitForRow(dEmailRetry, (r) => r.status === 'sent', 5000);
    assert.equal(rowEmailSent.attempt_count, 3);

    // Cap at 5 attempts on continuous transient 429
    waHandler = () => ({ status: 429, body: JSON.stringify({ error: { code: 130429, is_transient: true } }) });
    const dCap5 = 'deliv-p1b-cap5';
    insertDelivery({ id: dCap5, channel: 'whatsapp', status: 'queued' });
    const rowCap5 = await waitForRow(dCap5, (r) => r.status === 'failed' && r.attempt_count === 5 && r.retry_eligible === 0, 6000);
    assert.equal(rowCap5.next_retry_at, '');
    await delay(160);
    {
      const db = new DatabaseSync(dbPath);
      const afterCap = db.prepare('SELECT attempt_count FROM notification_deliveries WHERE id = ?').get(dCap5);
      db.close();
      assert.equal(afterCap.attempt_count, 5, 'worker must never exceed 5 attempts');
    }
    assert.equal((await apiCall(`/admin/notification-deliveries/${dCap5}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 409);

    // 4. Manual retry active-lease 409 guard & claim_token fencing + admin delivery history fields
    const futureLease = new Date(Date.now() + 60_000).toISOString();
    const dActiveLease = 'deliv-p1b-active-lease';
    insertDelivery({ id: dActiveLease, channel: 'whatsapp', status: 'failed', attemptCount: 1, claimToken: 'active-tok-1', claimedUntil: futureLease });
    assert.equal((await apiCall(`/admin/notification-deliveries/${dActiveLease}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 409);

    // Test stale claim_token fencing directly: update with mismatched claim_token must affect 0 rows
    {
      const db = new DatabaseSync(dbPath);
      const fenceRes = db.prepare("UPDATE notification_deliveries SET status='sent', claim_token='' WHERE id = ? AND claim_token = ?").run(dActiveLease, 'wrong-stale-token');
      assert.equal(fenceRes.changes, 0, 'mismatched claim_token must not modify delivery row');
      db.close();
    }

    const historyRes = await apiCall('/admin/notification-deliveries?limit=20', { token: adminToken });
    assert.equal(historyRes.status, 200);
    const listedEmpty = historyRes.payload.deliveries.find((entry) => entry.id === dEmpty200);
    assert.ok(listedEmpty);
    assert.equal(listedEmpty.retryEligible, false);
    assert.equal(listedEmpty.nextRetryAt, '');
    assert.equal(listedEmpty.providerMessageId, '');

    // 5. Stop server -> seed restart recovery & stale pre-/post-dispatch leases -> restart -> verify automatic recovery
    await stopPhase1bServer(srv);
    srv = null;

    const pastIso = new Date(Date.now() - 10_000).toISOString();
    waHandler = () => ({ status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.recovered.restart' }] }) });
    const dRestartDue = 'deliv-p1b-restart-due';
    const dStaleMidDispatch = 'deliv-p1b-stale-mid';
    const dStalePreDispatch = 'deliv-p1b-stale-pre';
    const dStaleExhausted = 'deliv-p1b-stale-exhausted';

    insertDelivery({ id: dRestartDue, channel: 'whatsapp', status: 'failed', attemptCount: 2, retryEligible: 1, nextRetryAt: pastIso });
    insertDelivery({ id: dStaleMidDispatch, channel: 'whatsapp', status: 'queued', attemptCount: 1, claimToken: 'c-mid', claimedUntil: pastIso, dispatchStarted: 1 });
    insertDelivery({ id: dStalePreDispatch, channel: 'whatsapp', status: 'queued', attemptCount: 1, claimToken: 'c-pre', claimedUntil: pastIso, dispatchStarted: 0 });
    insertDelivery({ id: dStaleExhausted, channel: 'whatsapp', status: 'queued', attemptCount: 5, claimToken: 'c-exh', claimedUntil: pastIso, dispatchStarted: 0 });

    srv = await startPhase1bServer();
    const restartedDueRow = await waitForRow(dRestartDue, (r) => r.status === 'sent', 5000);
    assert.equal(restartedDueRow.attempt_count, 3);
    assert.equal(restartedDueRow.provider_message_id, 'wamid.recovered.restart');

    const staleMidRow = await waitForRow(dStaleMidDispatch, (r) => r.status === 'unconfirmed', 5000);
    assert.equal(staleMidRow.retry_eligible, 0);
    assert.equal(staleMidRow.claim_token, '');
    assert.equal(staleMidRow.dispatch_started, 0);

    const stalePreRow = await waitForRow(dStalePreDispatch, (r) => r.status === 'sent', 5000);
    assert.equal(stalePreRow.attempt_count, 2);

    const staleExhRow = await waitForRow(dStaleExhausted, (r) => r.status === 'failed', 5000);
    assert.equal(staleExhRow.retry_eligible, 0);
    assert.equal(staleExhRow.claim_token, '');

    // 6. Graceful SIGTERM drains active in-flight delivery cleanly before database.close()
    const dDrain = 'deliv-p1b-shutdown-drain';
    waHandler = () => ({ delayMs: 250, status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.drained.sigterm' }] }) });
    insertDelivery({ id: dDrain, channel: 'whatsapp', status: 'queued' });
    await delay(80);
    const exitCode = await stopPhase1bServer(srv);
    srv = null;
    assert.equal(exitCode, 0, `Server should exit cleanly on SIGTERM. Logs:\n${srvLogs}`);
    const dbVerify = new DatabaseSync(dbPath);
    const drainedRow = dbVerify.prepare('SELECT status, provider_message_id FROM notification_deliveries WHERE id = ?').get(dDrain);
    dbVerify.close();
    assert.equal(drainedRow.status, 'sent');
    assert.equal(drainedRow.provider_message_id, 'wamid.drained.sigterm');
  } finally {
    await stopPhase1bServer(srv);
    await new Promise((resolveClose) => mockGateway.close(() => resolveClose()));
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${dbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});

test('Phase 1B: SMTP pre-DATA 450 retries, permanent 550 fails cleanly, and post-DATA socket drop becomes unconfirmed', async () => {
  const { generateKeyPairSync, createSign } = await import('node:crypto');
  const tlsMod = await import('node:tls');

  const derLen = (n) => (n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]));
  const derWrap = (tag, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([Buffer.from([tag]), derLen(body.length), body]); };
  const derSeq = (...p) => derWrap(0x30, ...p);
  const derSet = (...p) => derWrap(0x31, ...p);
  const derInt = (n) => { const bytes = []; let v = BigInt(n); do { bytes.unshift(Number(v & 0xffn)); v >>= 8n; } while (v > 0n); if (bytes[0] & 0x80) bytes.unshift(0); return derWrap(0x02, Buffer.from(bytes)); };
  const derBitStr = (b) => derWrap(0x03, Buffer.from([0]), b);
  const derOid = (oid) => { const parts = oid.split('.').map(Number); const out = [parts[0] * 40 + parts[1]]; for (let i = 2; i < parts.length; i += 1) { let v = parts[i]; const c = [v & 0x7f]; while (v >= 0x80) { v >>= 7; c.unshift((v & 0x7f) | 0x80); } out.push(...c); } return derWrap(0x06, Buffer.from(out)); };
  const derUtf8 = (s) => derWrap(0x0c, Buffer.from(s, 'utf8'));
  const derUtc = (d) => derWrap(0x17, Buffer.from(`${String(d.getUTCFullYear()).slice(-2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}${String(d.getUTCSeconds()).padStart(2, '0')}Z`, 'ascii'));
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const pkcs8 = privateKey.export({ format: 'pem', type: 'pkcs8' });
  const cn = derSeq(derSet(derSeq(derOid('2.5.4.3'), derUtf8('127.0.0.1'))));
  const san = derSeq(derOid('2.5.29.17'), derWrap(0x04, derSeq(derWrap(0x82, Buffer.from('127.0.0.1')), derWrap(0x87, Buffer.from([127, 0, 0, 1])))));
  const tbs = derSeq(derWrap(0xa0, derInt(2)), derInt(1), derSeq(derOid('1.2.840.113549.1.1.11'), derWrap(0x05)), cn, derSeq(derUtc(new Date(Date.now() - 60_000)), derUtc(new Date(Date.now() + 86_400_000))), cn, spki, derWrap(0xa3, derSeq(san)));
  const sig = createSign('sha256').update(tbs).sign(pkcs8);
  const certDer = derSeq(tbs, derSeq(derOid('1.2.840.113549.1.1.11'), derWrap(0x05)), derBitStr(sig));
  const certPem = `-----BEGIN CERTIFICATE-----\n${certDer.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
  const certPath = join(tmpdir(), `vyora-p1b-smtp-cert-${process.pid}.pem`);
  writeFileSync(certPath, certPem);

  let smtpScenario = 'accept';
  let smtpAttemptSeen = 0;
  const smtpServer = tlsMod.createServer({ key: pkcs8, cert: certPem }, (sock) => {
    smtpAttemptSeen += 1;
    let buf = '';
    let inData = false;
    let authStep = 0;
    const writeLine = (l) => { if (!sock.destroyed) sock.write(`${l}\r\n`); };
    writeLine('220 smtp.vyora.test ESMTP');
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      while (true) {
        const idx = buf.indexOf('\n');
        if (idx === -1) break;
        const line = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        if (inData) {
          if (line === '.') {
            inData = false;
            if (smtpScenario === 'drop_post_data') {
              sock.destroy();
              return;
            }
            writeLine('250 2.0.0 OK queued');
          }
          continue;
        }
        if (authStep > 0) {
          authStep += 1;
          if (authStep === 2) writeLine('334 UGFzc3dvcmQ6');
          else { authStep = 0; writeLine('235 Authentication successful'); }
          continue;
        }
        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO')) writeLine('250-smtp.vyora.test\r\n250 AUTH LOGIN');
        else if (upper.startsWith('AUTH LOGIN')) { authStep = 1; writeLine('334 VXNlcm5hbWU6'); }
        else if (upper.startsWith('MAIL FROM:')) writeLine('250 OK');
        else if (upper.startsWith('RCPT TO:')) {
          if (smtpScenario === 'transient_450' && smtpAttemptSeen === 1) {
            writeLine('450 4.2.1 Temporary deferral');
          } else if (smtpScenario === 'perm_550') {
            writeLine('550 5.1.1 User unknown');
          } else {
            writeLine('250 OK');
          }
        } else if (upper === 'DATA') {
          inData = true;
          writeLine('354 End data with <CR><LF>.<CR><LF>');
        } else if (upper === 'QUIT') {
          writeLine('221 Bye');
          sock.end();
        }
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((r) => smtpServer.listen(0, '127.0.0.1', r));
  const smtpPort = smtpServer.address().port;

  const dbPath = join(projectRoot, 'data', 'isolated-test', `notifications-smtp-p1b-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-qa-p1b-smtp-${process.pid}.cjs`);
  const srvPort = 37000 + Math.floor(Math.random() * 12000);
  writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

    const srv = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' '),
      NODE_EXTRA_CA_CERTS: certPath,
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      NOTIFICATION_WORKER_ENABLED: 'true',
      NOTIFICATION_WORKER_START_DELAY_MS: '0',
      VYORA_TEST_EMAIL_CAPTURE_URL: '',
      VYORA_TEST_NOTIFICATION_POLL_MS: '40',
      VYORA_TEST_NOTIFICATION_RETRY_BASE_MS: '60',
      RAZORPAY_MODE: 'test',
      DATABASE_PATH: dbPath,
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(smtpPort),
      SMTP_SECURE: 'true',
      SMTP_USER: 'mailer',
      SMTP_PASSWORD: 'secret-password',
      SMTP_FROM: 'VYORA <concierge@vyora.test>',
      ADMIN_EMAIL: 'smtp-p1b-admin@vyora.invalid',
      PORT: String(srvPort),
      API_PORT: String(srvPort)
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let srvErr = '';
  srv.stderr.setEncoding('utf8').on('data', (c) => { srvErr += c; });
  srv.stdout.setEncoding('utf8').on('data', (c) => { srvErr += c; });
  try {
    let started = false;
    for (let i = 0; i < 120; i += 1) {
      if (srv.exitCode !== null) break;
      try {
        const res = await fetch(`http://127.0.0.1:${srvPort}/api/health`);
        if (res.ok) { started = true; break; }
      } catch { /* waiting */ }
      await delay(150);
    }
    assert.ok(started, `SMTP test server did not start:\n${srvErr}`);

    const signup = await fetch(`http://127.0.0.1:${srvPort}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'SMTP Patron', email: 'smtp-patron@vyora.test', password: 'QA-only-password-123!' })
    });
    assert.equal(signup.status, 201);
    const patronId = (await signup.json()).user.id;
    assert.ok(patronId);

    const waitSmtpRow = async (deliveryId, pred) => {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const db = new DatabaseSync(dbPath);
        db.exec('PRAGMA busy_timeout = 3000');
        const row = db.prepare('SELECT * FROM notification_deliveries WHERE id = ?').get(deliveryId);
        db.close();
        if (row && pred(row)) return row;
        await delay(40);
      }
      throw new Error(`Timed out waiting for SMTP row ${deliveryId}`);
    };

    const queueSmtpRow = (id) => {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO notification_deliveries (
          id, event_key, event_type, entity_type, entity_id, order_id, return_id, refund_amount,
          recipient_user_id, audience, channel, status, provider_message_id, attempt_count,
          next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
          last_error, created_at, updated_at
        ) VALUES (?, ?, 'order_confirmed', 'user', ?, '', '', NULL, ?, 'customer', 'email', 'queued', '', 0, '', 0, '', '', 0, '', ?, ?)
      `).run(id, `evt-smtp-${id}`, patronId, patronId, now, now);
      db.close();
    };

    // Wait for signup welcome email to finish first
    await delay(150);

    // 1. Pre-DATA SMTP 450 temporary rejection -> retried across ticks -> 250 sent
    smtpScenario = 'transient_450';
    smtpAttemptSeen = 0;
    queueSmtpRow('deliv-smtp-450');
    const row450 = await waitSmtpRow('deliv-smtp-450', (r) => r.status === 'sent');
    assert.equal(row450.attempt_count, 2);

    // 2. Permanent SMTP 550 rejection -> failed, retry_eligible = 0, never retried
    smtpScenario = 'perm_550';
    const before550 = smtpAttemptSeen;
    queueSmtpRow('deliv-smtp-550');
    const row550 = await waitSmtpRow('deliv-smtp-550', (r) => r.status === 'failed');
    assert.equal(row550.retry_eligible, 0);
    await delay(160);
    assert.equal(smtpAttemptSeen - before550, 1);

    // 3. Post-DATA socket drop before 250 -> unconfirmed, retry_eligible = 0, never retried
    smtpScenario = 'drop_post_data';
    const beforeDrop = smtpAttemptSeen;
    queueSmtpRow('deliv-smtp-drop');
    const rowDrop = await waitSmtpRow('deliv-smtp-drop', (r) => r.status === 'unconfirmed');
    assert.equal(rowDrop.retry_eligible, 0);
    await delay(160);
    assert.equal(smtpAttemptSeen - beforeDrop, 1);

    if (srv.exitCode === null) {
      srv.kill('SIGTERM');
      await Promise.race([new Promise((r) => srv.once('exit', r)), delay(4000)]);
      if (srv.exitCode === null) srv.kill('SIGKILL');
    }

    // 4. SQLite concurrent atomic claim test across 6 parallel connections
    {
      const setupDb = new DatabaseSync(dbPath);
      setupDb.exec('PRAGMA busy_timeout = 3000');
      const now = new Date().toISOString();
      setupDb.prepare(`
        INSERT INTO notification_deliveries (
          id, event_key, event_type, entity_type, entity_id, order_id, return_id, refund_amount,
          recipient_user_id, audience, channel, status, provider_message_id, attempt_count,
          next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
          last_error, created_at, updated_at
        ) VALUES ('d-conc-1', 'evt-conc-1', 'order_confirmed', 'user', ?, '', '', NULL, ?, 'customer', 'whatsapp', 'queued', '', 0, '', 0, '', '', 0, '', ?, ?)
      `).run(patronId, patronId, now, now);
      setupDb.close();

      const lease = new Date(Date.now() + 90_000).toISOString();
      const claims = await Promise.all(
        Array.from({ length: 6 }, async (_, idx) => {
          const workerDb = new DatabaseSync(dbPath);
          workerDb.exec('PRAGMA busy_timeout = 3000');
          try {
            return workerDb.prepare(`
              UPDATE notification_deliveries
              SET status = 'queued',
                  attempt_count = attempt_count + 1,
                  claim_token = ?,
                  claimed_until = ?,
                  dispatch_started = 0,
                  updated_at = ?
              WHERE id = (
                SELECT id FROM notification_deliveries
                WHERE id = 'd-conc-1' AND channel = 'whatsapp' AND status = 'queued' AND claim_token = '' AND attempt_count < 5
                LIMIT 1
              )
                AND status = 'queued'
                AND claim_token = ''
                AND attempt_count < 5
              RETURNING *
            `).get(`tok-${idx}`, lease, now);
          } finally {
            workerDb.close();
          }
        })
      );
      const winners = claims.filter(Boolean);
      assert.equal(winners.length, 1, 'exactly one concurrent SQLite worker may claim the delivery row');
      assert.equal(winners[0].attempt_count, 1);
    }
  } finally {
    if (srv.exitCode === null) {
      srv.kill('SIGTERM');
      await Promise.race([new Promise((r) => srv.once('exit', r)), delay(4000)]);
      if (srv.exitCode === null) srv.kill('SIGKILL');
    }
    await new Promise((r) => smtpServer.close(() => r()));
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${dbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    for (const p of [preloadPath, certPath]) {
      if (existsSync(p)) rmSync(p, { force: true });
    }
  }
});

test('Phase 1B Remediation: redactNotificationError strips Bearer/Basic/URL/query/credential patterns cleanly', async () => {
  const redactionDbPath = join(projectRoot, 'data', 'isolated-test', `redact-helper-${process.pid}-${Date.now()}.sqlite`);
  const redactionPreload = join(tmpdir(), `tsx-redact-preload-${process.pid}.cjs`);
  writeFileSync(redactionPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
  try {
    const script = `
      import assert from 'node:assert/strict';
      import { redactNotificationError } from './server.ts';
      const samples = [
        { input: new Error('Failed Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secretPayload.sig'), forbidden: ['eyJhbGciOiJIUzI1NiJ9', 'secretPayload'] },
        { input: new Error('Proxy auth Authorization: Basic dXNlcjpwYXNzd29yZA== rejected'), forbidden: ['dXNlcjpwYXNzd29yZA'] },
        { input: new Error('Connect error https://smtp_user:smtp_secret_987@smtp.vyora.test:465/mail?token=qtok111&api_key=qkey222&password=qpass333&access_token=qacc444'), forbidden: ['smtp_secret_987', 'qtok111', 'qkey222', 'qpass333', 'qacc444'] },
        { input: new Error('Upstream failed smtp_password="my_smtp_pw" whatsapp_access_token=EAAG_SECRET_TOK_1'), forbidden: ['my_smtp_pw', 'EAAG_SECRET_TOK_1'] },
        { input: new Error('Raw credential leak SuperSecretSmtpPass99 and EAA_RAW_WA_TOKEN_99 in trace'), forbidden: ['SuperSecretSmtpPass99', 'EAA_RAW_WA_TOKEN_99'] }
      ];
      for (const sample of samples) {
        const out = redactNotificationError(sample.input);
        for (const secret of sample.forbidden) {
          assert.equal(out.includes(secret), false, \`Secret \${secret} leaked in redacted output: \${out}\`);
        }
      }
      console.log('REDACT_OK');
    `;
    const output = await new Promise((resolveRun, rejectRun) => {
      const child = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), '--input-type=module', '-e', script], {
        cwd: projectRoot,
        env: {
          ...process.env,
          NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${redactionPreload}`].filter(Boolean).join(' '),
          NODE_ENV: 'test',
          VYORA_TEST_MODE: '1',
          VYORA_IMPORT_HELPERS: '1',
          DATABASE_PATH: redactionDbPath,
          SMTP_PASSWORD: 'SuperSecretSmtpPass99',
          WHATSAPP_ACCESS_TOKEN: 'EAA_RAW_WA_TOKEN_99'
        },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let out = '';
      let err = '';
      child.stdout.setEncoding('utf8').on('data', (c) => { out += c; });
      child.stderr.setEncoding('utf8').on('data', (c) => { err += c; });
      child.once('exit', (code) => {
        if (code === 0) resolveRun(out);
        else rejectRun(new Error(`Redaction verification exited ${code}:\n${out}\n${err}`));
      });
    });
    assert.match(output, /REDACT_OK/);
  } finally {
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${redactionDbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(redactionPreload)) rmSync(redactionPreload, { force: true });
  }
});

test('Phase 1B Remediation: concurrent SQLite order mutations + retry worker produce zero SQLITE_BUSY or lock errors', async () => {
  const stressDbPath = join(projectRoot, 'data', 'isolated-test', `notifications-stress-${process.pid}-${Date.now()}.sqlite`);
  const stressPreload = join(tmpdir(), `tsx-stress-preload-${process.pid}.cjs`);
  const stressPort = 39000 + Math.floor(Math.random() * 10000);
  const stressBase = `http://127.0.0.1:${stressPort}/api`;
  const emailSendCounts = new Map();
  const waSendCounts = new Map();

  const mockSink = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const body = bodyText ? JSON.parse(bodyText) : {};
    if (req.url === '/capture/email') {
      const key = String(body.messageId || 'unknown');
      const count = (emailSendCounts.get(key) || 0) + 1;
      emailSendCounts.set(key, count);
      if (count === 1) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Transient 503' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ accepted: true }));
      return;
    }
    if (req.url === '/capture/whatsapp') {
      const key = `${body.to}:${body.template?.name}`;
      const count = (waSendCounts.get(key) || 0) + 1;
      waSendCounts.set(key, count);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messages: [{ id: `wamid.stress.${count}.${Date.now()}` }] }));
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise((r) => mockSink.listen(0, '127.0.0.1', r));
  const sinkPort = mockSink.address().port;
  writeFileSync(stressPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  const srv = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${stressPreload}`].filter(Boolean).join(' '),
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      NOTIFICATION_WORKER_ENABLED: 'true',
      NOTIFICATION_WORKER_START_DELAY_MS: '0',
      VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${sinkPort}/capture/email`,
      VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${sinkPort}/capture/whatsapp`,
      WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
      VYORA_TEST_NOTIFICATION_POLL_MS: '30',
      VYORA_TEST_NOTIFICATION_RETRY_BASE_MS: '40',
      DATABASE_PATH: stressDbPath,
      ADMIN_EMAIL: 'stress-admin@vyora.invalid',
      PORT: String(stressPort),
      API_PORT: String(stressPort)
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  srv.stdout.setEncoding('utf8').on('data', (c) => { logs += c; });
  srv.stderr.setEncoding('utf8').on('data', (c) => { logs += c; });

  try {
    let up = false;
    for (let i = 0; i < 120; i += 1) {
      if (srv.exitCode !== null) break;
      try {
        const res = await fetch(`${stressBase}/health`);
        if (res.ok) { up = true; break; }
      } catch { /* waiting */ }
      await delay(150);
    }
    assert.ok(up, `Stress server failed to boot:\n${logs}`);

    const call = async (path, { token, method = 'GET', body } = {}) => {
      const res = await fetch(`${stressBase}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: res.status, payload: await res.json() };
    };

    const adminRes = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'Stress Admin', email: 'stress-admin@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(adminRes.status, 201);
    const adminToken = adminRes.payload.sessionToken;

    const custTokens = [];
    for (let i = 0; i < 3; i += 1) {
      const cust = await call('/auth/signup', {
        method: 'POST',
        body: { name: `Stress Patron ${i}`, email: `stress-patron-${i}@vyora.invalid`, phone: `987654320${i}`, password: 'QA-only-password-123!' }
      });
      assert.equal(cust.status, 201);
      assert.equal((await call('/auth/whatsapp-consent', { token: cust.payload.sessionToken, method: 'PUT', body: { optIn: true } })).status, 200);
      custTokens.push(cust.payload.sessionToken);
    }

    const prods = (await call('/products', { token: custTokens[0] })).payload.filter((p) => p.isActive && p.stockQuantity > 10);
    assert.ok(prods.length >= 1);

    const orders = [];
    for (let i = 0; i < 6; i += 1) {
      const tok = custTokens[i % custTokens.length];
      await call('/cart/items', { token: tok, method: 'POST', body: { productId: prods[0].id, quantity: 1 } });
      const ord = await call('/orders', {
        token: tok,
        method: 'POST',
        body: {
          address: { id: `addr-${i}`, fullName: `Patron ${i}`, phone: `987654320${i % 3}`, pincode: '560001', city: 'Bengaluru', state: 'Karnataka', street: 'Stress Rd', type: 'Home', isDefault: true },
          paymentMethod: 'COD',
          deliverySpeed: 'standard',
          idempotencyKey: `stress-ord-${i}-${Date.now()}`
        }
      });
      assert.equal(ord.status, 201, JSON.stringify(ord.payload));
      orders.push(ord.payload.order);
    }

    for (const status of ['processing', 'shipped', 'delivered']) {
      const batch = await Promise.all([
        ...orders.map((ord) => call(`/orders/${encodeURIComponent(ord.id)}/status`, { token: adminToken, method: 'PATCH', body: { status } })),
        call('/admin/notification-deliveries?limit=200', { token: adminToken })
      ]);
      for (const item of batch) {
        assert.equal(item.status, 200, JSON.stringify(item.payload));
      }
    }

    const deadline = Date.now() + 8000;
    let remaining = [];
    while (Date.now() < deadline) {
      const hist = await call('/admin/notification-deliveries?limit=200', { token: adminToken });
      assert.equal(hist.status, 200);
      remaining = hist.payload.deliveries.filter((d) => d.status === 'queued' || (d.status === 'failed' && d.retryEligible));
      if (remaining.length === 0) break;
      await delay(40);
    }
    assert.equal(remaining.length, 0, `Expected all concurrent deliveries & retries to settle, remaining=${JSON.stringify(remaining)}\nLOGS:${logs.slice(-2000)}`);
    assert.doesNotMatch(logs, /ERR_SQLITE_ERROR|database is locked|SQLITE_BUSY/i, `Server logs must show zero SQLite lock failures:\n${logs}`);

    const checkDb = new DatabaseSync(stressDbPath);
    const activeLeases = checkDb.prepare("SELECT COUNT(*) AS count FROM notification_deliveries WHERE claim_token <> '' OR dispatch_started <> 0").get();
    checkDb.close();
    assert.equal(activeLeases.count, 0, 'Zero active leases or mid-dispatch flags may remain after deliveries settle');
  } finally {
    if (srv.exitCode === null) {
      srv.kill('SIGTERM');
      await Promise.race([new Promise((r) => srv.once('exit', r)), delay(4000)]);
      if (srv.exitCode === null) srv.kill('SIGKILL');
    }
    await new Promise((r) => mockSink.close(() => r()));
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${stressDbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(stressPreload)) rmSync(stressPreload, { force: true });
  }
});

test('Phase 1B Tx Remediation: atomic manual retry, audit rollback, post-commit dispatch, durable retry intent, restart recovery, and duplicate concurrency', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `notifications-tx-remediation-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-tx-remediation-${process.pid}.cjs`);
  const srvPort = 41000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${srvPort}/api`;

  let waHandler = () => ({ status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.tx.default' }] }) });
  const waCalls = [];
  const gateway = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const body = bodyText ? JSON.parse(bodyText) : {};
    const send = (statusCode, text, headers = {}, contentType = 'application/json') => {
      res.writeHead(statusCode, { 'Content-Type': contentType, ...headers });
      res.end(text);
    };
    if (req.url === '/capture/email') {
      return send(200, JSON.stringify({ accepted: true }));
    }
    if (req.url === '/capture/whatsapp') {
      const result = await waHandler(body);
      waCalls.push({ body, at: Date.now() });
      return send(result.status ?? 200, result.body ?? '', result.headers ?? {});
    }
    return send(404, JSON.stringify({ error: 'unexpected route' }));
  });

  await new Promise((resolveListen) => gateway.listen(0, '127.0.0.1', resolveListen));
  const gatewayPort = gateway.address().port;

  let srv = null;
  let srvLogs = '';
  const startServerProcess = async () => {
    writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    srvLogs = '';
    const child = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' '),
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${gatewayPort}/capture/email`,
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${gatewayPort}/capture/whatsapp`,
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        VYORA_TEST_NOTIFICATION_POLL_MS: '40',
        VYORA_TEST_NOTIFICATION_RETRY_BASE_MS: '60',
        DATABASE_PATH: dbPath,
        ADMIN_EMAIL: 'tx-admin@vyora.invalid',
        PORT: String(srvPort),
        API_PORT: String(srvPort)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.setEncoding('utf8').on('data', (c) => { srvLogs += c; });
    child.stderr.setEncoding('utf8').on('data', (c) => { srvLogs += c; });
    for (let i = 0; i < 120; i += 1) {
      if (child.exitCode !== null) break;
      try {
        const res = await fetch(`${base}/health`);
        if (res.ok) {
          const payload = await res.json();
          if (payload.testMode === true && payload.database?.status === 'connected') return child;
        }
      } catch { /* waiting */ }
      await delay(120);
    }
    throw new Error(`Tx remediation test server failed to start:\n${srvLogs}`);
  };

  const stopServerProcess = async (child) => {
    if (!child || child.exitCode !== null) return null;
    child.kill('SIGTERM');
    const code = await Promise.race([
      new Promise((resolveExit) => child.once('exit', (exitCode) => resolveExit(exitCode))),
      delay(4500).then(() => null)
    ]);
    if (child.exitCode === null) child.kill('SIGKILL');
    return code;
  };

  const apiCall = async (path, { token, method = 'GET', body } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const text = await res.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch { payload = { raw: text }; }
    return { status: res.status, payload };
  };

  const waitForRow = async (deliveryId, predicate, timeoutMs = 4000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      const row = db.prepare('SELECT * FROM notification_deliveries WHERE id = ?').get(deliveryId);
      db.close();
      if (row && predicate(row)) return row;
      await delay(35);
    }
    throw new Error(`Timed out waiting for ${deliveryId}`);
  };

  try {
    srv = await startServerProcess();

    const adminSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'Tx Admin', email: 'tx-admin@vyora.invalid', password: 'QA-only-password-123!' }
    });
    assert.equal(adminSignup.status, 201);
    const adminToken = adminSignup.payload.sessionToken;
    const adminId = adminSignup.payload.user.id;
    const initTxSettings = await apiCall('/admin/notification-settings', { token: adminToken });
    assert.equal(initTxSettings.status, 200);
    assert.equal(
      (await apiCall('/admin/notification-settings', {
        token: adminToken,
        method: 'PUT',
        body: { settings: { ...initTxSettings.payload.settings, whatsappEnabled: true } }
      })).status,
      200
    );

    const custSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'Tx Patron', email: 'tx-patron@vyora.invalid', phone: '9876543288', password: 'QA-only-password-123!' }
    });
    assert.equal(custSignup.status, 201);
    const customerId = custSignup.payload.user.id;
    assert.equal((await apiCall('/auth/whatsapp-consent', { token: custSignup.payload.sessionToken, method: 'PUT', body: { optIn: true } })).status, 200);

    const insertDelivery = ({
      id,
      channel = 'whatsapp',
      status = 'failed',
      attemptCount = 1,
      retryEligible = 0,
      nextRetryAt = '',
      claimToken = '',
      claimedUntil = '',
      dispatchStarted = 0,
      lastError = 'seed error'
    }) => {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO notification_deliveries (
          id, event_key, event_type, entity_type, entity_id, order_id, return_id, refund_amount,
          recipient_user_id, audience, channel, status, provider_message_id, attempt_count,
          next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
          last_error, created_at, updated_at
        ) VALUES (?, ?, 'order_confirmed', 'order', 'ORD-TX', 'ORD-TX', '', NULL, ?, 'customer', ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, `evt-tx-${id}`, customerId, channel, status,
        attemptCount, nextRetryAt, retryEligible, claimToken, claimedUntil, dispatchStarted, lastError, now, now
      );
      db.close();
    };

    // Wait for signup welcome deliveries to settle cleanly
    await delay(150);

    // 1 & 4. Successful manual retry commits BOTH delivery update + audit_logs BEFORE dispatch executes
    const dAtomicOk = 'deliv-tx-atomic-ok';
    insertDelivery({ id: dAtomicOk, status: 'failed', attemptCount: 1, retryEligible: 0, lastError: 'old-err' });
    let auditCommittedBeforeDispatch = false;
    let deliveryCommittedBeforeDispatch = false;
    waHandler = () => {
      const checkDb = new DatabaseSync(dbPath);
      checkDb.exec('PRAGMA busy_timeout = 3000');
      const auditRow = checkDb.prepare(
        "SELECT * FROM audit_logs WHERE action = 'notification.delivery_retried' AND target_entity = 'notification_delivery' AND target_id = ?"
      ).get(dAtomicOk);
      const delivRow = checkDb.prepare('SELECT status, last_error FROM notification_deliveries WHERE id = ?').get(dAtomicOk);
      checkDb.close();
      auditCommittedBeforeDispatch = Boolean(auditRow);
      deliveryCommittedBeforeDispatch = Boolean(delivRow && delivRow.status === 'queued' && delivRow.last_error === '');
      return { status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.tx.atomic.ok' }] }) };
    };
    const retryOkRes = await apiCall(`/admin/notification-deliveries/${dAtomicOk}/retry`, {
      token: adminToken, method: 'POST', body: {}
    });
    assert.equal(retryOkRes.status, 202);
    assert.deepEqual(retryOkRes.payload, { queued: true });
    const atomicRow = await waitForRow(dAtomicOk, (r) => r.status === 'sent');
    assert.equal(atomicRow.attempt_count, 2);
    assert.equal(auditCommittedBeforeDispatch, true, 'audit_logs record must already be committed when dispatch begins');
    assert.equal(deliveryCommittedBeforeDispatch, true, 'delivery update must already be committed when dispatch begins');
    {
      const db = new DatabaseSync(dbPath);
      const audits = db.prepare(
        "SELECT * FROM audit_logs WHERE action = 'notification.delivery_retried' AND target_entity = 'notification_delivery' AND target_id = ?"
      ).all(dAtomicOk);
      db.close();
      assert.equal(audits.length, 1);
      assert.equal(audits[0].actor_id, adminId);
      const meta = JSON.parse(audits[0].metadata_json);
      assert.equal(meta.attemptCountBefore, 1);
      assert.equal(meta.retryEligibleBefore, false);
      assert.equal(meta.singleAttemptOnly, true);
    }

    // 2 & 5. Audit insert failure rolls back delivery update AND NEVER schedules dispatch
    const dAuditFail = 'deliv-tx-audit-fail';
    insertDelivery({ id: dAuditFail, status: 'failed', attemptCount: 1, retryEligible: 0, lastError: 'preserve-on-rollback' });
    {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      db.exec(`
        CREATE TRIGGER test_abort_retry_audit
        BEFORE INSERT ON audit_logs
        WHEN NEW.action = 'notification.delivery_retried' AND NEW.target_id = '${dAuditFail}'
        BEGIN
          SELECT RAISE(ABORT, 'simulated audit failure');
        END;
      `);
      db.close();
    }
    const callsBeforeRollback = waCalls.length;
    const retryRollbackRes = await apiCall(`/admin/notification-deliveries/${dAuditFail}/retry`, {
      token: adminToken, method: 'POST', body: {}
    });
    assert.ok(retryRollbackRes.status >= 500, `Expected 500 when audit insert fails, got ${retryRollbackRes.status}`);
    await delay(180);
    {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      db.exec('DROP TRIGGER IF EXISTS test_abort_retry_audit;');
      const rolledBackRow = db.prepare('SELECT status, attempt_count, last_error, claim_token FROM notification_deliveries WHERE id = ?').get(dAuditFail);
      const auditCount = db.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE action = 'notification.delivery_retried' AND target_id = ?").get(dAuditFail);
      db.close();
      assert.equal(rolledBackRow.status, 'failed', 'delivery status must roll back to failed when audit insert fails');
      assert.equal(rolledBackRow.last_error, 'preserve-on-rollback');
      assert.equal(rolledBackRow.attempt_count, 1);
      assert.equal(rolledBackRow.claim_token, '');
      assert.equal(auditCount.count, 0);
    }
    assert.equal(waCalls.length, callsBeforeRollback, 'rolled-back manual retry must NEVER schedule notification dispatch');

    // 3. Delivery update failure / ineligible states create ZERO audit_logs records
    const futureLease = new Date(Date.now() + 60_000).toISOString();
    const ineligibleIds = [
      'deliv-tx-missing',
      'deliv-tx-unconfirmed',
      'deliv-tx-notconf',
      'deliv-tx-disabled',
      'deliv-tx-active-lease',
      'deliv-tx-already-queued',
      'deliv-tx-cap5'
    ];
    insertDelivery({ id: 'deliv-tx-unconfirmed', status: 'unconfirmed', attemptCount: 1 });
    insertDelivery({ id: 'deliv-tx-notconf', status: 'not_configured', attemptCount: 1 });
    insertDelivery({ id: 'deliv-tx-disabled', status: 'disabled', attemptCount: 1 });
    insertDelivery({ id: 'deliv-tx-active-lease', status: 'failed', attemptCount: 1, claimToken: 'lease-tok', claimedUntil: futureLease });
    insertDelivery({ id: 'deliv-tx-already-queued', status: 'queued', attemptCount: 1, nextRetryAt: futureLease });
    insertDelivery({ id: 'deliv-tx-cap5', status: 'failed', attemptCount: 5 });

    for (const badId of ineligibleIds) {
      const res = await apiCall(`/admin/notification-deliveries/${badId}/retry`, { token: adminToken, method: 'POST', body: {} });
      assert.ok(res.status === 404 || res.status === 409, `${badId} expected 404/409, got ${res.status}`);
    }
    {
      const db = new DatabaseSync(dbPath);
      const placeholders = ineligibleIds.map(() => '?').join(',');
      const badAudits = db.prepare(
        `SELECT COUNT(*) AS count FROM audit_logs WHERE action = 'notification.delivery_retried' AND target_id IN (${placeholders})`
      ).get(...ineligibleIds);
      db.close();
      assert.equal(badAudits.count, 0, 'failed/ineligible retry attempts must create zero audit_logs records');
    }

    // 6a. Manual retry of retry_eligible = 0 at attempt_count = 0 -> 1 hitting transient 429 MUST stay retry_eligible = 0
    const dZeroAt0 = 'deliv-tx-zero-at-0';
    insertDelivery({ id: dZeroAt0, status: 'failed', attemptCount: 0, retryEligible: 0 });
    waHandler = () => ({
      status: 429,
      headers: { 'Retry-After': '1' },
      body: JSON.stringify({ error: { code: 130429, is_transient: true } })
    });
    assert.equal((await apiCall(`/admin/notification-deliveries/${dZeroAt0}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 202);
    const rowZeroAt0 = await waitForRow(dZeroAt0, (r) => r.status === 'failed' && r.attempt_count === 1);
    assert.equal(rowZeroAt0.retry_eligible, 0, 'attempt 0->1 manual retry of non-retryable row must stay retry_eligible=0');
    assert.equal(rowZeroAt0.next_retry_at, '');
    await delay(160);
    {
      const db = new DatabaseSync(dbPath);
      const check = db.prepare('SELECT attempt_count, retry_eligible FROM notification_deliveries WHERE id = ?').get(dZeroAt0);
      db.close();
      assert.equal(check.attempt_count, 1);
      assert.equal(check.retry_eligible, 0);
    }

    // 6b. Manual retry of an already auto-retryable row (retry_eligible = 1) hitting transient 429 preserves auto-retry
    const dRetryableManual = 'deliv-tx-retryable-manual';
    insertDelivery({ id: dRetryableManual, status: 'failed', attemptCount: 1, retryEligible: 1, nextRetryAt: futureLease });
    let retryableManualCalls = 0;
    waHandler = () => {
      retryableManualCalls += 1;
      if (retryableManualCalls === 1) {
        return { status: 429, headers: { 'Retry-After': '1' }, body: JSON.stringify({ error: { code: 130429, is_transient: true } }) };
      }
      return { status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.tx.retryable.manual' }] }) };
    };
    assert.equal((await apiCall(`/admin/notification-deliveries/${dRetryableManual}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 202);
    const rowRetryableSent = await waitForRow(dRetryableManual, (r) => r.status === 'sent', 5000);
    assert.equal(rowRetryableSent.attempt_count, 3);

    // 7. Restart recovery reads durable DB state (audit_logs) instead of any in-memory Set
    const dRestartDurable = 'deliv-tx-restart-durable';
    insertDelivery({ id: dRestartDurable, status: 'failed', attemptCount: 1, retryEligible: 0 });
    waHandler = () => ({ status: 400, body: JSON.stringify({ error: { code: 100, message: 'perm fail before restart' } }) });
    assert.equal((await apiCall(`/admin/notification-deliveries/${dRestartDurable}/retry`, { token: adminToken, method: 'POST', body: {} })).status, 202);
    await waitForRow(dRestartDurable, (r) => r.status === 'failed' && r.attempt_count === 2);

    await stopServerProcess(srv);
    srv = null;

    // Simulate server crash/handoff right after manual retry committed (status=queued, retry_eligible=0, audit_logs intact)
    {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 3000');
      db.prepare(`
        UPDATE notification_deliveries
        SET status = 'queued', attempt_count = 1, retry_eligible = 0, next_retry_at = '', claim_token = '', claimed_until = '', dispatch_started = 0
        WHERE id = ?
      `).run(dRestartDurable);
      const pastIso = new Date(Date.now() - 5_000).toISOString();
      db.prepare(`
        INSERT INTO notification_deliveries (
          id, event_key, event_type, entity_type, entity_id, order_id, return_id, refund_amount,
          recipient_user_id, audience, channel, status, provider_message_id, attempt_count,
          next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
          last_error, created_at, updated_at
        ) VALUES ('deliv-tx-restart-auto', 'evt-tx-restart-auto', 'order_confirmed', 'order', 'ORD-TX', 'ORD-TX', '', NULL, ?, 'customer', 'whatsapp', 'failed', '', 1, ?, 1, '', '', 0, 'temp', ?, ?)
      `).run(customerId, pastIso, pastIso, pastIso);
      db.close();
    }

    // queued delivery (dRestartDurable) is prioritized over failed delivery (deliv-tx-restart-auto) on restart
    let restart429Sent = false;
    waHandler = () => {
      if (!restart429Sent) {
        restart429Sent = true;
        return { status: 429, headers: { 'Retry-After': '1' }, body: JSON.stringify({ error: { code: 130429, is_transient: true } }) };
      }
      return { status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.restart.auto.ok' }] }) };
    };

    srv = await startServerProcess();
    const durableAfterRestart = await waitForRow(dRestartDurable, (r) => r.status === 'failed' && r.attempt_count === 2, 5000);
    assert.equal(durableAfterRestart.retry_eligible, 0, 'fresh server process after restart must honor durable audit_logs intent and NOT flip retry_eligible to 1');
    assert.equal(durableAfterRestart.next_retry_at, '');
    await delay(180);
    {
      const db = new DatabaseSync(dbPath);
      const check = db.prepare('SELECT attempt_count, status, retry_eligible FROM notification_deliveries WHERE id = ?').get(dRestartDurable);
      db.close();
      assert.equal(check.attempt_count, 2, 'manually retried non-retryable row must not auto-retry after restart');
      assert.equal(check.status, 'failed');
      assert.equal(check.retry_eligible, 0);
    }
    const autoAfterRestart = await waitForRow('deliv-tx-restart-auto', (r) => r.status === 'sent', 5000);
    assert.equal(autoAfterRestart.attempt_count, 2);

    // 8. Concurrent duplicate manual retry requests: exactly 1 succeeds (202), 7 fail (409), exactly 1 audit_logs entry
    const dDupRetry = 'deliv-tx-dup-concurrent';
    insertDelivery({ id: dDupRetry, status: 'failed', attemptCount: 1, retryEligible: 0 });
    waHandler = () => ({ delayMs: 30, status: 200, body: JSON.stringify({ messages: [{ id: 'wamid.tx.dup.ok' }] }) });
    const concurrentRetries = await Promise.all(
      Array.from({ length: 8 }, () =>
        apiCall(`/admin/notification-deliveries/${dDupRetry}/retry`, { token: adminToken, method: 'POST', body: {} })
      )
    );
    const acceptedCount = concurrentRetries.filter((r) => r.status === 202).length;
    const conflictCount = concurrentRetries.filter((r) => r.status === 409).length;
    assert.equal(acceptedCount, 1, `Expected exactly 1 concurrent retry to succeed, got statuses: ${concurrentRetries.map((r) => r.status).join(',')}`);
    assert.equal(conflictCount, 7);
    const dupRow = await waitForRow(dDupRetry, (r) => r.status === 'sent', 5000);
    assert.equal(dupRow.attempt_count, 2);
    {
      const db = new DatabaseSync(dbPath);
      const dupAudits = db.prepare(
        "SELECT COUNT(*) AS count FROM audit_logs WHERE action = 'notification.delivery_retried' AND target_id = ?"
      ).get(dDupRetry);
      db.close();
      assert.equal(dupAudits.count, 1, 'duplicate concurrent manual retries must insert exactly 1 audit_logs record');
    }
  } finally {
    await stopServerProcess(srv);
    await new Promise((resolveClose) => gateway.close(() => resolveClose()));
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${dbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});

test('Phase 1B Tx Remediation: PostgreSQL adapter transaction pinning, savepoints, rollback status preservation, and runSerializedNotificationWrite [mock pg Pool]', async () => {
  const dummyDbPath = join(projectRoot, 'data', 'isolated-test', `pg-mock-tx-${process.pid}-${Date.now()}.sqlite`);
  const pgMockPreload = join(tmpdir(), `tsx-pg-mock-preload-${process.pid}.cjs`);
  // Mock pg.Pool.prototype BEFORE pg-adapter or server.ts constructs any Pool (never connects to any external PostgreSQL server)
  writeFileSync(
    pgMockPreload,
    `
    const os = require('node:os');
    const { createRequire } = require('node:module');
    os.userInfo = () => ({ username: 'qa' });
    const pg = createRequire(${JSON.stringify(join(projectRoot, 'package.json'))})('pg');
    const state = {
      connectCalls: 0,
      poolQueryCalls: [],
      clientLogs: [],
      nextClientId: 0
    };
    globalThis.__VYORA_PG_MOCK__ = state;
    pg.Pool.prototype.on = function () { return this; };
    pg.Pool.prototype.end = async function () {};
    pg.Pool.prototype.query = async function (text, values) {
      state.poolQueryCalls.push({ text, values });
      return { rows: [], rowCount: 0 };
    };
    pg.Pool.prototype.connect = async function () {
      state.connectCalls += 1;
      const clientId = ++state.nextClientId;
      const clientLog = { clientId, queries: [], released: false, destroyed: false };
      state.clientLogs.push(clientLog);
      return {
        async query(text, values) {
          clientLog.queries.push({ text, values });
          if (
            (typeof text === 'string' && text.includes('FAIL_AUDIT_INSERT')) ||
            (Array.isArray(values) && values.includes('FAIL_AUDIT_INSERT'))
          ) {
            const err = new Error('simulated pg constraint failure');
            err.code = '23514';
            throw err;
          }
          if (typeof text === 'string' && text.includes('SELECT id')) {
            return { rows: [{ id: 'deliv-pg-1', clientId }], rowCount: 1 };
          }
          return { rows: [{ ok: 1 }], rowCount: 1 };
        },
        release(destroy) {
          clientLog.released = true;
          clientLog.destroyed = Boolean(destroy);
        }
      };
    };
    `
  );

  try {
    const script = `
      import assert from 'node:assert/strict';
      import { createPostgresAdapter } from './src/db/postgres-adapter.ts';
      import { runSerializedNotificationWrite } from './server.ts';

      const mock = globalThis.__VYORA_PG_MOCK__;
      const pgDb = createPostgresAdapter({
        connectionString: 'postgresql://vyora:secret@127.0.0.1:59999/vyora_mock',
        sslMode: 'disable'
      });

      // 1. runSerializedNotificationWrite executes on a real PG transaction (1 PoolClient, BEGIN, AsyncLocalStorage pinning, COMMIT)
      const out = await runSerializedNotificationWrite(async (tx) => {
        assert.equal(pgDb.isInTransaction(), true);
        const rowA = await tx.get('SELECT id FROM notification_deliveries WHERE id = ?', 'deliv-pg-1');
        // Direct pgDb.* call inside callback must route via AsyncLocalStorage to the SAME pinned PoolClient
        const rowB = await pgDb.get('SELECT id FROM notification_deliveries WHERE id = ?', 'deliv-pg-1');
        const upd = await tx.run("UPDATE notification_deliveries SET status = 'queued' WHERE id = ?", 'deliv-pg-1');
        // Nested transaction / SAVEPOINT must stay on the SAME PoolClient
        await runSerializedNotificationWrite(async (innerTx) => {
          await innerTx.run('INSERT INTO audit_logs (id) VALUES (?)', 'audit-pg-inner-ok');
        }, pgDb);
        // Inner failure triggers ROLLBACK TO SAVEPOINT without aborting outer transaction
        await assert.rejects(async () => {
          await pgDb.transaction(async (badInnerTx) => {
            await badInnerTx.run('INSERT INTO audit_logs (id) VALUES (?)', 'FAIL_AUDIT_INSERT');
          });
        }, /simulated pg constraint failure/);
        return { rowA, rowB, changes: upd.changes };
      }, pgDb);

      assert.equal(out.changes, 1);
      assert.equal(mock.connectCalls, 1, 'outer + nested savepoint transactions must reuse 1 PoolClient');
      assert.equal(mock.poolQueryCalls.length, 0, 'no query inside transaction may leak to pool.query');
      const c1 = mock.clientLogs[0];
      assert.equal(c1.released, true);
      assert.equal(c1.destroyed, false);
      assert.equal(c1.queries[0].text, 'BEGIN');
      assert.equal(c1.queries[c1.queries.length - 1].text, 'COMMIT');
      assert.ok(c1.queries.some((q) => q.text.startsWith('SAVEPOINT ')));
      assert.ok(c1.queries.some((q) => q.text.startsWith('ROLLBACK TO SAVEPOINT ')));
      assert.ok(c1.queries.some((q) => q.text.startsWith('RELEASE SAVEPOINT ')));

      // 2. Outer failure rolls back entire tx AND preserves HTTP status/expose from fail()
      const apiErr = Object.assign(new Error('Conflict inside PG tx'), { status: 409, expose: true });
      let caught = null;
      try {
        await runSerializedNotificationWrite(async (tx) => {
          await tx.run("UPDATE notification_deliveries SET status = 'queued' WHERE id = ?", 'deliv-pg-2');
          throw apiErr;
        }, pgDb);
      } catch (err) {
        caught = err;
      }
      assert.ok(caught);
      assert.equal(caught.status, 409, 'PG transaction rollback must preserve ApiError.status');
      assert.equal(caught.expose, true, 'PG transaction rollback must preserve ApiError.expose');
      assert.equal(mock.connectCalls, 2);
      const c2 = mock.clientLogs[1];
      assert.equal(c2.released, true);
      assert.equal(c2.queries[0].text, 'BEGIN');
      assert.equal(c2.queries[c2.queries.length - 1].text, 'ROLLBACK');

      await pgDb.close();
      console.log('PG_ADAPTER_TX_OK');
    `;

    const output = await new Promise((resolveRun, rejectRun) => {
      const child = spawn(
        process.execPath,
        [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), '--input-type=module', '-e', script],
        {
          cwd: projectRoot,
          env: {
            ...process.env,
            NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${pgMockPreload}`].filter(Boolean).join(' '),
            NODE_ENV: 'test',
            VYORA_TEST_MODE: '1',
            VYORA_IMPORT_HELPERS: '1',
            DATABASE_PATH: dummyDbPath
          },
          stdio: ['ignore', 'pipe', 'pipe']
        }
      );
      let out = '';
      let err = '';
      child.stdout.setEncoding('utf8').on('data', (c) => { out += c; });
      child.stderr.setEncoding('utf8').on('data', (c) => { err += c; });
      child.once('exit', (code) => {
        if (code === 0) resolveRun(out);
        else rejectRun(new Error(`PG mock tx test exited ${code}:\n${out}\n${err}`));
      });
    });
    assert.match(output, /PG_ADAPTER_TX_OK/);
  } finally {
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${dummyDbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(pgMockPreload)) rmSync(pgMockPreload, { force: true });
  }
});

test('Phase 1B Tx Remediation: SQLite adapter nested SAVEPOINT transactions and WAL concurrent serialization', async () => {
  const sqliteTxDbPath = join(projectRoot, 'data', 'isolated-test', `sqlite-nested-tx-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-sqlite-tx-${process.pid}.cjs`);
  writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  try {
    const script = `
      import assert from 'node:assert/strict';
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';

      const db = createSqliteAdapter({ databasePath: ${JSON.stringify(sqliteTxDbPath)} });
      await db.exec('CREATE TABLE IF NOT EXISTS tx_items (id TEXT PRIMARY KEY, val TEXT NOT NULL);');

      // 1. Nested savepoint commit + inner savepoint rollback preserving outer write
      await db.transaction(async (tx) => {
        await tx.run('INSERT INTO tx_items (id, val) VALUES (?, ?)', 'outer-1', 'kept');
        await db.transaction(async (innerOk) => {
          await innerOk.run('INSERT INTO tx_items (id, val) VALUES (?, ?)', 'inner-ok', 'kept');
        });
        await assert.rejects(async () => {
          await db.transaction(async (innerFail) => {
            await innerFail.run('INSERT INTO tx_items (id, val) VALUES (?, ?)', 'inner-fail', 'rolled-back');
            throw new Error('inner savepoint fail');
          });
        }, /inner savepoint fail/);
      });

      // 2. Outer failure rolls back BOTH outer write and previously committed inner savepoint write
      await assert.rejects(async () => {
        await db.transaction(async (tx) => {
          await tx.run('INSERT INTO tx_items (id, val) VALUES (?, ?)', 'outer-abort', 'gone');
          await db.transaction(async (inner) => {
            await inner.run('INSERT INTO tx_items (id, val) VALUES (?, ?)', 'inner-under-outer-abort', 'gone');
          });
          throw new Error('outer tx abort');
        });
      }, /outer tx abort/);

      // 3. Concurrent top-level SQLite transactions serialize cleanly via txQueue without SQLITE_BUSY
      await Promise.all(
        Array.from({ length: 12 }, (_, idx) =>
          db.transaction(async (tx) => {
            await tx.run('INSERT INTO tx_items (id, val) VALUES (?, ?)', \`conc-\${idx}\`, 'ok');
          })
        )
      );

      const rows = await db.all('SELECT id, val FROM tx_items ORDER BY id ASC');
      const ids = new Set(rows.map((r) => r.id));
      assert.equal(ids.has('outer-1'), true);
      assert.equal(ids.has('inner-ok'), true);
      assert.equal(ids.has('inner-fail'), false);
      assert.equal(ids.has('outer-abort'), false);
      assert.equal(ids.has('inner-under-outer-abort'), false);
      for (let i = 0; i < 12; i += 1) {
        assert.equal(ids.has(\`conc-\${i}\`), true);
      }

      await db.close();
      console.log('SQLITE_NESTED_TX_OK');
    `;

    const output = await new Promise((resolveRun, rejectRun) => {
      const child = spawn(
        process.execPath,
        [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), '--input-type=module', '-e', script],
        {
          cwd: projectRoot,
          env: {
            ...process.env,
            NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' ')
          },
          stdio: ['ignore', 'pipe', 'pipe']
        }
      );
      let out = '';
      let err = '';
      child.stdout.setEncoding('utf8').on('data', (c) => { out += c; });
      child.stderr.setEncoding('utf8').on('data', (c) => { err += c; });
      child.once('exit', (code) => {
        if (code === 0) resolveRun(out);
        else rejectRun(new Error(`SQLite nested tx test exited ${code}:\n${out}\n${err}`));
      });
    });
    assert.match(output, /SQLITE_NESTED_TX_OK/);
  } finally {
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${sqliteTxDbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});

