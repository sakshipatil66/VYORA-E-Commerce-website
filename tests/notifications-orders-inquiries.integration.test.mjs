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
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/email`,
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${gatewayAddress.port}/capture/whatsapp`,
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
