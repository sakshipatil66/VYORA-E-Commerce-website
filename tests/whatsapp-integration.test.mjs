import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import {
  WHATSAPP_TEMPLATE_CONTRACTS,
  WHATSAPP_TEMPLATE_EVENTS,
  buildPhoneLookupCandidates,
  buildWhatsAppTemplateParameters,
  computeWhatsAppStatusTransition,
  extractInboundWhatsAppOptOuts,
  isValidWhatsAppApiVersion,
  isValidWhatsAppPhoneNumberId,
  isWhatsAppOptOutMessage,
  normalizeWhatsAppRecipientPhone,
  verifyWebhookSignature,
  verifyWebhookVerifyToken
} from '../src/lib/whatsapp-cloud.ts';
import {
  DEFAULT_WHATSAPP_MESSAGE,
  buildWhatsAppClickToChatUrl,
  getWhatsAppConfig,
  normalizeWhatsAppNumber
} from '../src/lib/whatsapp.ts';

test('all 19 WhatsApp template contracts have fixed placeholder counts and safe single-line parameters', () => {
  assert.equal(WHATSAPP_TEMPLATE_EVENTS.length, 19);

  for (const event of WHATSAPP_TEMPLATE_EVENTS) {
    const contract = WHATSAPP_TEMPLATE_CONTRACTS[event];
    assert.ok(contract.envVar.startsWith('WHATSAPP_TEMPLATE_'), `${event} envVar`);
    assert.equal(contract.parameters.length, contract.placeholderCount, `${event} parameter specs`);
    for (let i = 1; i <= contract.placeholderCount; i += 1) {
      assert.ok(contract.recommendedBody.includes(`{{${i}}}`), `${event} body missing {{${i}}}`);
    }

    const sparse = buildWhatsAppTemplateParameters(event, { entityId: 'ENT-1' });
    const rich = buildWhatsAppTemplateParameters(event, {
      orderId: 'VYO-1001',
      returnId: 'RET-1001',
      refundId: 'REF-1001',
      entityId: 'INQ-1001',
      amount: 4950,
      status: 'shipped\nline2\ttab',
      courierName: 'BlueDart   Express',
      trackingNumber: 'AWB123456',
      estimatedDeliveryDate: '2026-12-30',
      inquirySubject: 'Sizing   help\nplease',
      inquiryName: 'Ananya'
    });

    assert.equal(sparse.length, contract.placeholderCount, `${event} sparse length must match contract`);
    assert.equal(rich.length, contract.placeholderCount, `${event} rich length must match contract`);

    for (const param of [...sparse, ...rich]) {
      assert.equal(param.type, 'text');
      assert.ok(param.text.length > 0, `${event} parameter must be non-empty`);
      assert.equal(/[\r\n\t]/.test(param.text), false, `${event} parameter must not contain newlines/tabs`);
      assert.equal(/\s{2,}/.test(param.text), false, `${event} parameter must not contain consecutive spaces`);
    }
  }
});

test('phone normalization never silently guesses a country code', () => {
  assert.deepEqual(normalizeWhatsAppRecipientPhone('9876543210'), {
    ok: false,
    reason: 'missing_country_code',
    digits: ''
  });
  assert.deepEqual(normalizeWhatsAppRecipientPhone('9876543210', '91'), {
    ok: true,
    digits: '919876543210',
    usedDefaultCountryCode: true
  });
  assert.deepEqual(normalizeWhatsAppRecipientPhone('+91 98765-43210', '1'), {
    ok: true,
    digits: '919876543210',
    usedDefaultCountryCode: false
  });
  assert.deepEqual(normalizeWhatsAppRecipientPhone('00919876543210'), {
    ok: true,
    digits: '919876543210',
    usedDefaultCountryCode: false
  });
  assert.deepEqual(normalizeWhatsAppRecipientPhone('919876543210'), {
    ok: true,
    digits: '919876543210',
    usedDefaultCountryCode: false
  });
  assert.equal(normalizeWhatsAppRecipientPhone('12345', '91').ok, false);
  assert.equal(normalizeWhatsAppRecipientPhone('1234567890123456', '91').ok, false);

  assert.deepEqual(buildPhoneLookupCandidates('919876543210', '91'), ['919876543210', '9876543210']);
  assert.deepEqual(buildPhoneLookupCandidates('919876543210', ''), ['919876543210']);
});

test('API version, Phone Number ID, verify token, and HMAC signature validators behave safely', () => {
  assert.equal(isValidWhatsAppApiVersion('v21.0'), true);
  assert.equal(isValidWhatsAppApiVersion('v22.0'), true);
  assert.equal(isValidWhatsAppApiVersion('21.0'), false);
  assert.equal(isValidWhatsAppApiVersion('v21.0/extra'), false);

  assert.equal(isValidWhatsAppPhoneNumberId('109876543210987'), true);
  assert.equal(isValidWhatsAppPhoneNumberId('abc123456'), false);
  assert.equal(isValidWhatsAppPhoneNumberId('12345'), false);

  assert.equal(verifyWebhookVerifyToken('secret-token', 'secret-token'), true);
  assert.equal(verifyWebhookVerifyToken('secret-tokeN', 'secret-token'), false);
  assert.equal(verifyWebhookVerifyToken('', ''), false);
  assert.equal(verifyWebhookVerifyToken('short', 'secret-token'), false);

  const rawBody = Buffer.from('{"entry":[]}', 'utf8');
  const sig = `sha256=${createHmac('sha256', 'app-secret').update(rawBody).digest('hex')}`;
  assert.equal(verifyWebhookSignature(rawBody, sig, 'app-secret'), true);
  assert.equal(verifyWebhookSignature(rawBody, `sha256=${'0'.repeat(64)}`, 'app-secret'), false);
  assert.equal(verifyWebhookSignature(undefined, sig, 'app-secret'), false);
  assert.equal(verifyWebhookSignature(rawBody, sig, ''), false);
});

test('inbound opt-out keyword parser matches commands without false positives on sentences', () => {
  for (const kw of ['STOP', 'stop', 'Stop!', 'UNSUBSCRIBE', 'cancel', 'END', 'QUIT', 'OPT OUT', 'optout', 'stop all']) {
    assert.equal(isWhatsAppOptOutMessage(kw), true, `expected opt-out for "${kw}"`);
  }
  assert.equal(isWhatsAppOptOutMessage('Please do not cancel my order'), false);
  assert.equal(isWhatsAppOptOutMessage('Where is my order?'), false);
  assert.equal(isWhatsAppOptOutMessage(''), false);

  const extracted = extractInboundWhatsAppOptOuts({
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                { from: '919876543210', id: 'wamid.1', type: 'text', text: { body: 'STOP' } },
                { from: '919876543211', id: 'wamid.2', type: 'text', text: { body: 'Please help with sizing' } },
                { from: '919876543212', id: 'wamid.3', type: 'button', button: { text: 'Unsubscribe' } }
              ]
            }
          }
        ]
      }
    ]
  });
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].fromDigits, '919876543210');
  assert.equal(extracted[1].fromDigits, '919876543212');
});

test('webhook status transition guard prevents regression and preserves last_error', () => {
  assert.deepEqual(computeWhatsAppStatusTransition('sent', 'delivered', '', ''), {
    shouldUpdate: true,
    nextStatus: 'delivered',
    nextLastError: ''
  });
  assert.deepEqual(computeWhatsAppStatusTransition('delivered', 'read', '', ''), {
    shouldUpdate: true,
    nextStatus: 'read',
    nextLastError: ''
  });
  assert.deepEqual(computeWhatsAppStatusTransition('delivered', 'failed', '', 'Late error'), {
    shouldUpdate: false,
    nextStatus: 'delivered',
    nextLastError: ''
  });
  assert.deepEqual(computeWhatsAppStatusTransition('read', 'failed', '', 'Late error'), {
    shouldUpdate: false,
    nextStatus: 'read',
    nextLastError: ''
  });
  assert.deepEqual(computeWhatsAppStatusTransition('failed', 'sent', 'Recipient unreachable', ''), {
    shouldUpdate: false,
    nextStatus: 'failed',
    nextLastError: 'Recipient unreachable'
  });
  assert.deepEqual(computeWhatsAppStatusTransition('sent', 'failed', '', 'Blocked'), {
    shouldUpdate: true,
    nextStatus: 'failed',
    nextLastError: 'Blocked'
  });
});

test('Click-to-Chat helper safely handles unset and valid business numbers', () => {
  assert.equal(normalizeWhatsAppNumber(''), '');
  assert.equal(normalizeWhatsAppNumber('0091 90000-00000'), '919000000000');
  assert.equal(buildWhatsAppClickToChatUrl(''), null);
  assert.equal(
    buildWhatsAppClickToChatUrl('+91 90000 00000', DEFAULT_WHATSAPP_MESSAGE),
    `https://wa.me/919000000000?text=${encodeURIComponent(DEFAULT_WHATSAPP_MESSAGE)}`
  );
  const cfg = getWhatsAppConfig();
  assert.equal(cfg.isConfigured, false);
  assert.equal(cfg.url, null);
});

test('end-to-end WhatsApp consent, opt-out webhook, fixed params, and status transitions (isolated mock)', async () => {
  const isolatedRoot = join(process.cwd(), 'data', 'isolated-test');
  const tempDir = mkdtempSync(join(isolatedRoot, 'wa-e2e-'));
  const dbPath = join(tempDir, 'vyora.sqlite');
  const capturedWhatsApp = [];
  let serverProcess;
  let mockServer;

  try {
    mockServer = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        if (req.url === '/capture/whatsapp') {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const msgId = `wamid.mock.${capturedWhatsApp.length + 1}`;
          capturedWhatsApp.push({ payload, msgId });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ messages: [{ id: msgId }] }));
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: `mail-${randomUUID()}` }));
      });
    });
    await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockServer.address().port;

    const apiPort = 3900 + Math.floor(Math.random() * 500);
    const appSecret = 'wa-e2e-secret';
    const verifyToken = 'wa-e2e-verify';

    let serverOutput = '';
    serverProcess = spawn('node', ['--import', 'tsx', 'server.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(apiPort),
        API_PORT: String(apiPort),
        DATABASE_PATH: dbPath,
        VYORA_TEST_MODE: '1',
        VYORA_LOCAL_SQLITE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_NOTIFICATION_POLL_MS: '40',
        ADMIN_EMAIL: 'wa-admin@vyora.local',
        ADMIN_PASSWORD: 'WaAdminPassword@123',
        WHATSAPP_ACCESS_TOKEN: 'mock-token-value',
        WHATSAPP_PHONE_NUMBER_ID: '109876543210987',
        WHATSAPP_API_VERSION: 'v21.0',
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        WHATSAPP_APP_SECRET: appSecret,
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: verifyToken,
        WHATSAPP_TEMPLATE_LANGUAGE: 'en',
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${mockPort}/capture/whatsapp`,
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${mockPort}/capture/email`
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProcess.stdout?.setEncoding('utf8').on('data', (c) => { serverOutput += c; });
    serverProcess.stderr?.setEncoding('utf8').on('data', (c) => { serverOutput += c; });

    const baseUrl = `http://127.0.0.1:${apiPort}/api`;
    const healthyUntil = Date.now() + 20000;
    let ready = false;
    while (Date.now() < healthyUntil) {
      if (serverProcess.exitCode !== null) break;
      try {
        const res = await fetch(`${baseUrl}/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch { /* retry */ }
      await delay(100);
    }
    assert.equal(ready, true, `isolated server failed to start:\n${serverOutput}`);

    const call = async (path, { method = 'GET', token, body } = {}) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      const text = await res.text();
      let payload = text;
      try { payload = JSON.parse(text); } catch { /* leave text */ }
      return { status: res.status, payload };
    };

    const adminLogin = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'WA Admin', email: 'wa-admin@vyora.local', password: 'WaAdminPassword@123' }
    });
    assert.equal(adminLogin.status, 201, JSON.stringify(adminLogin.payload));
    const adminToken = adminLogin.payload.sessionToken;
    const initSettings = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(initSettings.status, 200);
    assert.equal(
      (await call('/admin/notification-settings', {
        token: adminToken,
        method: 'PUT',
        body: { settings: { ...initSettings.payload.settings, whatsappEnabled: true } }
      })).status,
      200
    );

    const signup = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'Consent Patron', email: 'consent@vyora.invalid', phone: '9876543210', password: 'PatronPassword@123' }
    });
    assert.equal(signup.status, 201, JSON.stringify(signup.payload));
    assert.equal(signup.payload.user.whatsappOptIn, false, 'new customers must default to NOT opted in');
    const customerToken = signup.payload.sessionToken;

    const productsRes = await call('/products', { token: customerToken });
    const product = productsRes.payload.find((p) => p.isActive && p.stockQuantity > 5);
    assert.ok(product, 'need an active product');

    const placeCodOrder = async (extra = {}) => {
      await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: product.id, quantity: 1 } });
      return call('/orders', {
        token: customerToken,
        method: 'POST',
        body: {
          address: {
            id: 'addr-1', fullName: 'Consent Patron', phone: '9876543210',
            pincode: '411004', city: 'Pune', state: 'Maharashtra', street: 'Test Road',
            type: 'Home', isDefault: true
          },
          paymentMethod: 'COD',
          deliverySpeed: 'standard',
          idempotencyKey: `wa-test-${randomUUID()}`,
          ...extra
        }
      });
    };

    // 1. Unconsented order -> no WhatsApp delivery queued
    const order1 = await placeCodOrder();
    assert.equal(order1.status, 201);
    await delay(250);
    const hist1 = await call('/admin/notification-deliveries', { token: adminToken });
    assert.equal(
      hist1.payload.deliveries.some((d) => d.orderId === order1.payload.order.id && d.channel === 'whatsapp' && d.audience === 'customer'),
      false,
      'unconsented customer must not receive WhatsApp'
    );

    // 2. Explicit checkout opt-in -> sends fixed 3-param order_confirmed template to 919876543210
    const order2 = await placeCodOrder({ whatsappOptIn: true });
    assert.equal(order2.status, 201);
    const waitUntil = Date.now() + 5000;
    while (Date.now() < waitUntil && capturedWhatsApp.length === 0) {
      await delay(50);
    }
    assert.equal(capturedWhatsApp.length, 1, 'opted-in order must send WhatsApp template');
    assert.equal(capturedWhatsApp[0].payload.to, '919876543210');
    assert.equal(
      capturedWhatsApp[0].payload.template.components[0].parameters.length,
      WHATSAPP_TEMPLATE_CONTRACTS.order_confirmed.placeholderCount
    );

    // 3. GET webhook verify token check
    const goodChallenge = await fetch(`${baseUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=CHALLENGE123`);
    assert.equal(goodChallenge.status, 200);
    assert.equal(await goodChallenge.text(), 'CHALLENGE123');
    const badChallenge = await fetch(`${baseUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=CHALLENGE123`);
    assert.equal(badChallenge.status, 403);

    // 4. Signed webhook status transitions + late failed ignored on read
    const signBody = (str) => `sha256=${createHmac('sha256', appSecret).update(str).digest('hex')}`;
    const postWebhook = (obj, sigOverride) => {
      const bodyStr = JSON.stringify(obj);
      return fetch(`${baseUrl}/webhooks/whatsapp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': sigOverride || signBody(bodyStr) },
        body: bodyStr
      });
    };

    const msgId = capturedWhatsApp[0].msgId;
    assert.equal((await postWebhook({ entry: [] }, `sha256=${'0'.repeat(64)}`)).status, 401);
    assert.equal((await postWebhook({ entry: [{ changes: [{ value: { statuses: [{ id: msgId, status: 'delivered' }] } }] }] })).status, 200);
    assert.equal((await postWebhook({ entry: [{ changes: [{ value: { statuses: [{ id: msgId, status: 'read' }] } }] }] })).status, 200);
    assert.equal((await postWebhook({ entry: [{ changes: [{ value: { statuses: [{ id: msgId, status: 'failed', errors: [{ title: 'Late failure' }] }] } }] }] })).status, 200);

    const hist2 = await call('/admin/notification-deliveries', { token: adminToken });
    const waRow = hist2.payload.deliveries.find((d) => d.providerMessageId === msgId);
    assert.ok(waRow);
    assert.equal(waRow.status, 'read');
    assert.equal(waRow.lastError, '');

    // 5. Verified inbound STOP webhook opts out customer
    const stopRes = await postWebhook({
      entry: [{ changes: [{ value: { messages: [{ from: '919876543210', id: 'wamid.in.1', type: 'text', text: { body: 'STOP' } }] } }] }]
    });
    assert.equal(stopRes.status, 200);
    const stopJson = await stopRes.json();
    assert.equal(stopJson.optOutsProcessed, 1);

    const meAfterStop = await call('/auth/me', { token: customerToken });
    assert.equal(meAfterStop.payload.user.whatsappOptIn, false);
    assert.ok(meAfterStop.payload.user.whatsappOptOutAt);

    // 6. Order after opt-out sends NO WhatsApp
    const order3 = await placeCodOrder();
    assert.equal(order3.status, 201);
    await delay(250);
    assert.equal(capturedWhatsApp.length, 1, 'opted-out customer must not receive WhatsApp');

    // 7. Explicit re-opt-in via PUT /api/auth/whatsapp-consent
    const reOptIn = await call('/auth/whatsapp-consent', { method: 'PUT', token: customerToken, body: { optIn: true } });
    assert.equal(reOptIn.status, 200);
    assert.equal(reOptIn.payload.user.whatsappOptIn, true);
    assert.equal(reOptIn.payload.user.whatsappOptOutAt, undefined);

    // 8. Admin settings exposes extended readiness & aggregate consent summary
    const settingsRes = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.payload.providers.whatsappWebhookPath, '/api/webhooks/whatsapp');
    assert.equal(settingsRes.payload.providers.whatsappDefaultCountryCode, '91');
    assert.equal(Object.keys(settingsRes.payload.providers.whatsappTemplateContracts).length, 19);
    assert.equal(settingsRes.payload.providers.whatsappConsentSummary.optedInCount, 1);
  } finally {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill('SIGTERM');
      await delay(300);
    }
    if (mockServer) await new Promise((resolve) => mockServer.close(resolve));
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('regression: customer-only consent access, phone-change consent reset, and immediate retry cancellation on profile opt-out', async () => {
  const isolatedRoot = join(process.cwd(), 'data', 'isolated-test');
  const tempDir = mkdtempSync(join(isolatedRoot, 'wa-reg-profile-'));
  const dbPath = join(tempDir, 'vyora.sqlite');
  let mockHits = 0;
  let serverProcess;
  let mockServer;

  try {
    mockServer = http.createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        if (req.url === '/capture/whatsapp') {
          mockHits += 1;
          res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '15' });
          res.end(
            JSON.stringify({
              error: {
                message: 'Service temporarily unavailable',
                type: 'OAuthException',
                code: 2,
                is_transient: true,
                fbtrace_id: `mock-reg-503-${mockHits}`
              }
            })
          );
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: `mail-${randomUUID()}` }));
      });
    });
    await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockServer.address().port;
    const apiPort = 4400 + Math.floor(Math.random() * 400);

    let serverOutput = '';
    serverProcess = spawn('node', ['--import', 'tsx', 'server.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(apiPort),
        API_PORT: String(apiPort),
        DATABASE_PATH: dbPath,
        VYORA_TEST_MODE: '1',
        VYORA_LOCAL_SQLITE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_NOTIFICATION_POLL_MS: '40',
        ADMIN_EMAIL: 'wa-reg-admin@vyora.local',
        ADMIN_PASSWORD: 'WaAdminPassword@123',
        WHATSAPP_ACCESS_TOKEN: 'mock-token-value',
        WHATSAPP_PHONE_NUMBER_ID: '109876543210987',
        WHATSAPP_API_VERSION: 'v21.0',
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        WHATSAPP_APP_SECRET: 'wa-reg-secret',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'wa-reg-verify',
        WHATSAPP_TEMPLATE_LANGUAGE: 'en',
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${mockPort}/capture/whatsapp`,
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${mockPort}/capture/email`
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProcess.stdout?.setEncoding('utf8').on('data', (c) => { serverOutput += c; });
    serverProcess.stderr?.setEncoding('utf8').on('data', (c) => { serverOutput += c; });

    const baseUrl = `http://127.0.0.1:${apiPort}/api`;
    const healthyUntil = Date.now() + 20000;
    let ready = false;
    while (Date.now() < healthyUntil) {
      if (serverProcess.exitCode !== null) break;
      try {
        const res = await fetch(`${baseUrl}/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch { /* retry */ }
      await delay(100);
    }
    assert.equal(ready, true, `isolated server failed to start:\n${serverOutput}`);

    const call = async (path, { method = 'GET', token, body } = {}) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      const text = await res.text();
      let payload = text;
      try { payload = JSON.parse(text); } catch { /* leave text */ }
      return { status: res.status, payload };
    };

    const adminSignup = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'WA Reg Admin', email: 'wa-reg-admin@vyora.local', password: 'WaAdminPassword@123' }
    });
    assert.equal(adminSignup.status, 201, JSON.stringify(adminSignup.payload));
    const adminToken = adminSignup.payload.sessionToken;
    const initSettings = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(initSettings.status, 200);
    assert.equal(
      (await call('/admin/notification-settings', {
        token: adminToken,
        method: 'PUT',
        body: { settings: { ...initSettings.payload.settings, whatsappEnabled: true } }
      })).status,
      200
    );

    // 1. Customer-only guard: admin must be blocked from PUT /api/auth/whatsapp-consent
    const adminOptIn = await call('/auth/whatsapp-consent', { method: 'PUT', token: adminToken, body: { optIn: true } });
    assert.equal(adminOptIn.status, 403);
    const adminOptOut = await call('/auth/whatsapp-consent', { method: 'PUT', token: adminToken, body: { optIn: false } });
    assert.equal(adminOptOut.status, 403);

    const signup = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'Phone Reset Patron', email: 'phone-reset@vyora.invalid', phone: '9876543210', password: 'PatronPassword@123' }
    });
    assert.equal(signup.status, 201, JSON.stringify(signup.payload));
    const customerToken = signup.payload.sessionToken;

    // 2. Opt in, confirm non-phone profile edit and same-phone edit preserve consent
    const optedIn = await call('/auth/whatsapp-consent', { method: 'PUT', token: customerToken, body: { optIn: true } });
    assert.equal(optedIn.status, 200);
    assert.equal(optedIn.payload.user.whatsappOptIn, true);
    assert.ok(optedIn.payload.user.whatsappOptInAt);
    const originalOptInAt = optedIn.payload.user.whatsappOptInAt;

    const nameOnlyEdit = await call('/auth/profile', { method: 'PATCH', token: customerToken, body: { name: 'Phone Reset Patron Updated' } });
    assert.equal(nameOnlyEdit.status, 200);
    assert.equal(nameOnlyEdit.payload.user.whatsappOptIn, true);
    assert.equal(nameOnlyEdit.payload.user.whatsappOptInAt, originalOptInAt);

    const samePhoneEdit = await call('/auth/profile', { method: 'PATCH', token: customerToken, body: { phone: '98765-43210' } });
    assert.equal(samePhoneEdit.status, 200);
    assert.equal(samePhoneEdit.payload.user.whatsappOptIn, true);
    assert.equal(samePhoneEdit.payload.user.whatsappOptInAt, originalOptInAt);

    // 3. Changing phone number clears opt-in, opt-in timestamp, and opt-out timestamp
    const changedPhone = await call('/auth/profile', { method: 'PATCH', token: customerToken, body: { phone: '9876543211' } });
    assert.equal(changedPhone.status, 200);
    assert.equal(changedPhone.payload.user.whatsappOptIn, false);
    assert.equal(changedPhone.payload.user.whatsappOptInAt, undefined);
    assert.equal(changedPhone.payload.user.whatsappOptOutAt, undefined);

    // 4. Trigger transient 503 so WhatsApp delivery sits at status='failed' & retryEligible=true, then opt out via profile
    const productsRes = await call('/products', { token: customerToken });
    const product = productsRes.payload.find((p) => p.isActive && p.stockQuantity > 5);
    assert.ok(product, 'need an active product');
    await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: product.id, quantity: 1 } });
    const orderRes = await call('/orders', {
      token: customerToken,
      method: 'POST',
      body: {
        address: {
          id: 'addr-reg-1', fullName: 'Phone Reset Patron', phone: '9876543211',
          pincode: '411004', city: 'Pune', state: 'Maharashtra', street: 'Test Road',
          type: 'Home', isDefault: true
        },
        paymentMethod: 'COD',
        deliverySpeed: 'standard',
        whatsappOptIn: true,
        idempotencyKey: `wa-reg-order-${randomUUID()}`
      }
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.payload.order.id;

    let failedRow;
    const waitUntil = Date.now() + 5000;
    while (Date.now() < waitUntil) {
      const hist = await call('/admin/notification-deliveries', { token: adminToken });
      const row = hist.payload.deliveries.find((d) => d.orderId === orderId && d.channel === 'whatsapp' && d.audience === 'customer');
      if (row && row.status === 'failed' && row.retryEligible === true) {
        failedRow = row;
        break;
      }
      await delay(50);
    }
    assert.ok(failedRow, 'expected transient 503 delivery to be failed and retryEligible=true');

    const profileOptOut = await call('/auth/whatsapp-consent', { method: 'PUT', token: customerToken, body: { optIn: false } });
    assert.equal(profileOptOut.status, 200);
    assert.equal(profileOptOut.payload.user.whatsappOptIn, false);
    assert.ok(profileOptOut.payload.user.whatsappOptOutAt);

    const histAfterOptOut = await call('/admin/notification-deliveries', { token: adminToken });
    const cancelledRow = histAfterOptOut.payload.deliveries.find((d) => d.id === failedRow.id);
    assert.ok(cancelledRow);
    assert.equal(cancelledRow.status, 'disabled');
    assert.equal(cancelledRow.retryEligible, false);
    assert.equal(cancelledRow.nextRetryAt, '');

    // 5. Changing phone after an opt-out also clears whatsappOptOutAt so fresh consent is required
    const changedPhoneAgain = await call('/auth/profile', { method: 'PATCH', token: customerToken, body: { phone: '9876543212' } });
    assert.equal(changedPhoneAgain.status, 200);
    assert.equal(changedPhoneAgain.payload.user.whatsappOptIn, false);
    assert.equal(changedPhoneAgain.payload.user.whatsappOptInAt, undefined);
    assert.equal(changedPhoneAgain.payload.user.whatsappOptOutAt, undefined);
  } finally {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill('SIGTERM');
      await delay(300);
    }
    if (mockServer) await new Promise((resolve) => mockServer.close(resolve));
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('regression: inbound STOP webhook immediately disables retry-eligible failed WhatsApp deliveries', async () => {
  const isolatedRoot = join(process.cwd(), 'data', 'isolated-test');
  const tempDir = mkdtempSync(join(isolatedRoot, 'wa-reg-stop-'));
  const dbPath = join(tempDir, 'vyora.sqlite');
  const appSecret = 'wa-stop-secret';
  let serverProcess;
  let mockServer;

  try {
    mockServer = http.createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        if (req.url === '/capture/whatsapp') {
          res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '15' });
          res.end(
            JSON.stringify({
              error: {
                message: 'Service temporarily unavailable',
                type: 'OAuthException',
                code: 2,
                is_transient: true,
                fbtrace_id: 'mock-stop-503'
              }
            })
          );
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: `mail-${randomUUID()}` }));
      });
    });
    await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockServer.address().port;
    const apiPort = 4800 + Math.floor(Math.random() * 400);

    let serverOutput = '';
    serverProcess = spawn('node', ['--import', 'tsx', 'server.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(apiPort),
        API_PORT: String(apiPort),
        DATABASE_PATH: dbPath,
        VYORA_TEST_MODE: '1',
        VYORA_LOCAL_SQLITE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_NOTIFICATION_POLL_MS: '40',
        ADMIN_EMAIL: 'wa-stop-admin@vyora.local',
        ADMIN_PASSWORD: 'WaAdminPassword@123',
        WHATSAPP_ACCESS_TOKEN: 'mock-token-value',
        WHATSAPP_PHONE_NUMBER_ID: '109876543210987',
        WHATSAPP_API_VERSION: 'v21.0',
        WHATSAPP_DEFAULT_COUNTRY_CODE: '91',
        WHATSAPP_APP_SECRET: appSecret,
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'wa-stop-verify',
        WHATSAPP_TEMPLATE_LANGUAGE: 'en',
        VYORA_TEST_WHATSAPP_API_URL: `http://127.0.0.1:${mockPort}/capture/whatsapp`,
        VYORA_TEST_EMAIL_CAPTURE_URL: `http://127.0.0.1:${mockPort}/capture/email`
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProcess.stdout?.setEncoding('utf8').on('data', (c) => { serverOutput += c; });
    serverProcess.stderr?.setEncoding('utf8').on('data', (c) => { serverOutput += c; });

    const baseUrl = `http://127.0.0.1:${apiPort}/api`;
    const healthyUntil = Date.now() + 20000;
    let ready = false;
    while (Date.now() < healthyUntil) {
      if (serverProcess.exitCode !== null) break;
      try {
        const res = await fetch(`${baseUrl}/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch { /* retry */ }
      await delay(100);
    }
    assert.equal(ready, true, `isolated server failed to start:\n${serverOutput}`);

    const call = async (path, { method = 'GET', token, body } = {}) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      const text = await res.text();
      let payload = text;
      try { payload = JSON.parse(text); } catch { /* leave text */ }
      return { status: res.status, payload };
    };

    const adminSignup = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'WA Stop Admin', email: 'wa-stop-admin@vyora.local', password: 'WaAdminPassword@123' }
    });
    assert.equal(adminSignup.status, 201, JSON.stringify(adminSignup.payload));
    const adminToken = adminSignup.payload.sessionToken;
    const initSettings = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(initSettings.status, 200);
    assert.equal(
      (await call('/admin/notification-settings', {
        token: adminToken,
        method: 'PUT',
        body: { settings: { ...initSettings.payload.settings, whatsappEnabled: true } }
      })).status,
      200
    );

    const signup = await call('/auth/signup', {
      method: 'POST',
      body: { name: 'Stop Retry Patron', email: 'stop-retry@vyora.invalid', phone: '9876543219', password: 'PatronPassword@123' }
    });
    assert.equal(signup.status, 201, JSON.stringify(signup.payload));
    const customerToken = signup.payload.sessionToken;

    const productsRes = await call('/products', { token: customerToken });
    const product = productsRes.payload.find((p) => p.isActive && p.stockQuantity > 5);
    assert.ok(product, 'need an active product');
    await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: product.id, quantity: 1 } });
    const orderRes = await call('/orders', {
      token: customerToken,
      method: 'POST',
      body: {
        address: {
          id: 'addr-stop-1', fullName: 'Stop Retry Patron', phone: '9876543219',
          pincode: '411004', city: 'Pune', state: 'Maharashtra', street: 'Test Road',
          type: 'Home', isDefault: true
        },
        paymentMethod: 'COD',
        deliverySpeed: 'standard',
        whatsappOptIn: true,
        idempotencyKey: `wa-stop-order-${randomUUID()}`
      }
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.payload.order.id;

    let failedRow;
    const waitUntil = Date.now() + 5000;
    while (Date.now() < waitUntil) {
      const hist = await call('/admin/notification-deliveries', { token: adminToken });
      const row = hist.payload.deliveries.find((d) => d.orderId === orderId && d.channel === 'whatsapp' && d.audience === 'customer');
      if (row && row.status === 'failed' && row.retryEligible === true) {
        failedRow = row;
        break;
      }
      await delay(50);
    }
    assert.ok(failedRow, 'expected transient 503 delivery to be failed and retryEligible=true');

    const bodyStr = JSON.stringify({
      entry: [{ changes: [{ value: { messages: [{ from: '919876543219', id: 'wamid.stop.retry', type: 'text', text: { body: 'STOP' } }] } }] }]
    });
    const sig = `sha256=${createHmac('sha256', appSecret).update(bodyStr).digest('hex')}`;
    const stopRes = await fetch(`${baseUrl}/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
      body: bodyStr
    });
    assert.equal(stopRes.status, 200);
    const stopJson = await stopRes.json();
    assert.equal(stopJson.optOutsProcessed, 1);

    const histAfterStop = await call('/admin/notification-deliveries', { token: adminToken });
    const cancelledRow = histAfterStop.payload.deliveries.find((d) => d.id === failedRow.id);
    assert.ok(cancelledRow);
    assert.equal(cancelledRow.status, 'disabled');
    assert.equal(cancelledRow.retryEligible, false);
    assert.equal(cancelledRow.nextRetryAt, '');
  } finally {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill('SIGTERM');
      await delay(300);
    }
    if (mockServer) await new Promise((resolve) => mockServer.close(resolve));
    rmSync(tempDir, { recursive: true, force: true });
  }
});

