import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import {
  classifyBrevoHttpFailure,
  isBrevoConfigValid,
  normalizeEmailProviderPreference,
  resolveActiveEmailProvider,
  scrubBrevoSecret,
  sendViaBrevoApi,
  verifyBrevoApiKey,
} from '../src/lib/email-provider.ts';

const projectRoot = resolve(import.meta.dirname, '..');

test('isBrevoConfigValid and normalizeEmailProviderPreference support brevo without breaking resend or smtp', () => {
  assert.equal(normalizeEmailProviderPreference('brevo'), 'brevo');
  assert.equal(normalizeEmailProviderPreference(' BREVO '), 'brevo');
  assert.equal(normalizeEmailProviderPreference('resend'), 'resend');
  assert.equal(normalizeEmailProviderPreference('smtp'), 'smtp');
  assert.equal(normalizeEmailProviderPreference('unknown'), 'auto');

  assert.equal(isBrevoConfigValid('xkeysib-valid-key-1234', 'orders@vyora.example'), true);
  assert.equal(isBrevoConfigValid('xkeysib-valid-key-1234', 'VYORA <orders@vyora.example>'), true);
  assert.equal(isBrevoConfigValid('short', 'orders@vyora.example'), false);
  assert.equal(isBrevoConfigValid('xkeysib-valid-key-1234', 'invalid-sender'), false);
  assert.equal(isBrevoConfigValid('xkeysib-valid-key-1234', 'Bad\r\nHeader <a@b.com>'), false);
});

test('resolveActiveEmailProvider selects EMAIL_PROVIDER=brevo and preserves Resend and SMTP behavior', () => {
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'brevo',
      testDatabaseMode: false,
      resendApiKey: 're_valid_key_12345',
      resendFrom: 'onboarding@resend.dev',
      brevoApiKey: 'xkeysib-valid-key-12345',
      brevoFrom: 'VYORA <orders@vyora.example>',
      smtpConfigured: true,
    }),
    'brevo'
  );
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'brevo',
      testDatabaseMode: false,
      resendApiKey: 're_valid_key_12345',
      resendFrom: 'onboarding@resend.dev',
      brevoApiKey: '',
      brevoFrom: '',
      smtpConfigured: true,
    }),
    'none'
  );
  // Existing Resend & SMTP precedence preserved
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'auto',
      testDatabaseMode: false,
      resendApiKey: 're_valid_key_12345',
      resendFrom: 'onboarding@resend.dev',
      brevoApiKey: 'xkeysib-valid-key-12345',
      brevoFrom: 'orders@vyora.example',
      smtpConfigured: true,
    }),
    'resend'
  );
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'auto',
      testDatabaseMode: false,
      brevoApiKey: 'xkeysib-valid-key-12345',
      brevoFrom: 'orders@vyora.example',
      smtpConfigured: true,
    }),
    'brevo'
  );
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'smtp',
      testDatabaseMode: false,
      brevoApiKey: 'xkeysib-valid-key-12345',
      brevoFrom: 'orders@vyora.example',
      smtpConfigured: true,
    }),
    'smtp'
  );
  // Never call live Brevo in test mode without loopback capture URL
  assert.equal(
    resolveActiveEmailProvider({
      preference: 'brevo',
      testDatabaseMode: true,
      brevoApiKey: 'xkeysib-valid-key-12345',
      brevoFrom: 'orders@vyora.example',
      smtpConfigured: false,
    }),
    'none'
  );
});

test('sendViaBrevoApi sends exact v3 payload, api-key header, UUID idempotencyKey, and validates messageId', async () => {
  const captured = [];
  const uuidKey = '550e8400-e29b-41d4-a716-446655440000';
  const res = await sendViaBrevoApi({
    apiKey: 'xkeysib-secret-test-key-1234',
    from: 'VYORA Concierge <orders@vyora.example>',
    to: 'customer@example.com',
    subject: 'VYORA · Order confirmed · Order VYO-123',
    text: 'Thank you for your order.',
    html: '<p>Thank you for your order.</p>',
    idempotencyKey: uuidKey,
    fetchImpl: async (url, init) => {
      captured.push({ url, init, body: JSON.parse(String(init?.body || '{}')) });
      return new Response(JSON.stringify({ messageId: '<20261223.12345@smtp-relay.mailin.fr>' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  assert.deepEqual(res, { ok: true, messageId: '<20261223.12345@smtp-relay.mailin.fr>' });
  assert.equal(captured.length, 1);
  assert.equal(captured[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(captured[0].init.method, 'POST');
  assert.equal(captured[0].init.headers['api-key'], 'xkeysib-secret-test-key-1234');
  assert.equal(captured[0].init.headers.Authorization, undefined);
  assert.deepEqual(captured[0].body.sender, { name: 'VYORA Concierge', email: 'orders@vyora.example' });
  assert.deepEqual(captured[0].body.to, [{ email: 'customer@example.com' }]);
  assert.equal(captured[0].body.textContent, 'Thank you for your order.');
  assert.equal(captured[0].body.htmlContent, '<p>Thank you for your order.</p>');
  assert.deepEqual(captured[0].body.headers, { idempotencyKey: uuidKey });

  // Non-UUID idempotency key is omitted so Brevo never returns 400; bare sender omits name
  const bareRes = await sendViaBrevoApi({
    apiKey: 'xkeysib-secret-test-key-1234',
    from: 'orders@vyora.example',
    to: 'customer@example.com',
    subject: 'Connectivity test',
    text: 'Plain text',
    html: '<p>HTML</p>',
    idempotencyKey: 'test-email-non-uuid',
    fetchImpl: async (url, init) => {
      captured.push({ url, init, body: JSON.parse(String(init?.body || '{}')) });
      return new Response(JSON.stringify({ messageId: '<test-msg@smtp-relay.mailin.fr>' }), { status: 201 });
    },
  });
  assert.equal(bareRes.ok, true);
  assert.deepEqual(captured[1].body.sender, { email: 'orders@vyora.example' });
  assert.equal(captured[1].body.headers, undefined);

  // 2xx without messageId -> unconfirmed (never fabricate synthetic ID)
  const emptyId = await sendViaBrevoApi({
    apiKey: 'xkeysib-secret-test-key-1234',
    from: 'orders@vyora.example',
    to: 'customer@example.com',
    subject: 'Test',
    text: 'Test',
    html: '<p>Test</p>',
    fetchImpl: async () => new Response(JSON.stringify({}), { status: 201 }),
  });
  assert.equal(emptyId.ok, false);
  assert.equal(emptyId.kind, 'unconfirmed');

  // 2xx with malformed JSON -> unconfirmed
  const badJson = await sendViaBrevoApi({
    apiKey: 'xkeysib-secret-test-key-1234',
    from: 'orders@vyora.example',
    to: 'customer@example.com',
    subject: 'Test',
    text: 'Test',
    html: '<p>Test</p>',
    fetchImpl: async () => new Response('not-json', { status: 201 }),
  });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.kind, 'unconfirmed');
});

test('classifyBrevoHttpFailure, network handling, and secret scrubbing handle all error classes safely', async () => {
  const secretKey = 'xkeysib-super-secret-value-999999';
  const scrubbed = scrubBrevoSecret(`Failed with ${secretKey} and xsmtpsib-other-secret-888888 api-key=abc123`, secretKey);
  assert.equal(scrubbed.includes(secretKey), false);
  assert.equal(scrubbed.includes('xsmtpsib-other-secret-888888'), false);
  assert.equal(scrubbed.includes('abc123'), false);

  const rateLimited = classifyBrevoHttpFailure(429, JSON.stringify({ code: 'rate_limit_exceeded', message: 'Too many requests' }), 5000, secretKey);
  assert.equal(rateLimited.kind, 'transient');
  assert.equal(rateLimited.retryAfterMs, 5000);

  const svcUnavailable = classifyBrevoHttpFailure(503, JSON.stringify({ message: 'Relay busy' }), undefined, secretKey);
  assert.equal(svcUnavailable.kind, 'transient');

  const ambiguous500 = classifyBrevoHttpFailure(500, JSON.stringify({ message: 'Internal error' }), undefined, secretKey);
  assert.equal(ambiguous500.kind, 'unconfirmed');

  const unauthIp = classifyBrevoHttpFailure(401, JSON.stringify({ code: 'unauthorized', message: `We have detected you are using an unrecognised IP address with ${secretKey}` }), undefined, secretKey);
  assert.equal(unauthIp.kind, 'permanent');
  assert.equal(unauthIp.message.includes(secretKey), false);
  assert.match(unauthIp.message, /Authorised IPs/i);

  const unverifiedSender = classifyBrevoHttpFailure(403, JSON.stringify({ message: 'Sender is not verified' }), undefined, secretKey);
  assert.equal(unverifiedSender.kind, 'permanent');
  assert.match(unverifiedSender.message, /BREVO_FROM/);

  const duplicate = classifyBrevoHttpFailure(400, JSON.stringify({ code: 'duplicate_parameter', message: 'Duplicate idempotency key' }), undefined, secretKey);
  assert.equal(duplicate.kind, 'permanent');
  assert.match(duplicate.message, /duplicate/i);

  const preConnect = await sendViaBrevoApi({
    apiKey: secretKey,
    from: 'orders@vyora.example',
    to: 'customer@example.com',
    subject: 'Test',
    text: 'Test',
    html: '<p>Test</p>',
    fetchImpl: async () => {
      const err = new Error('connect failed');
      err.cause = { code: 'ECONNREFUSED' };
      throw err;
    },
  });
  assert.equal(preConnect.ok, false);
  assert.equal(preConnect.kind, 'transient');

  const timeoutErr = await sendViaBrevoApi({
    apiKey: secretKey,
    from: 'orders@vyora.example',
    to: 'customer@example.com',
    subject: 'Test',
    text: 'Test',
    html: '<p>Test</p>',
    fetchImpl: async () => {
      throw new Error('Request timed out');
    },
  });
  assert.equal(timeoutErr.ok, false);
  assert.equal(timeoutErr.kind, 'unconfirmed');
});

test('verifyBrevoApiKey uses read-only GET /v3/account and never sends email', async () => {
  const calls = [];
  const okRes = await verifyBrevoApiKey({
    apiKey: 'xkeysib-verify-key-1234',
    from: 'VYORA <orders@vyora.example>',
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init?.method, headers: init?.headers });
      return new Response(JSON.stringify({ email: 'owner@vyora.example' }), { status: 200 });
    },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.configured, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/account');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers['api-key'], 'xkeysib-verify-key-1234');

  const unauth = await verifyBrevoApiKey({
    apiKey: 'xkeysib-bad-key-12345',
    from: 'orders@vyora.example',
    fetchImpl: async () => new Response(JSON.stringify({ message: 'Key not found xkeysib-bad-key-12345' }), { status: 401 }),
  });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.message.includes('xkeysib-bad-key-12345'), false);

  const limited = await verifyBrevoApiKey({
    apiKey: 'xkeysib-key-12345',
    from: 'orders@vyora.example',
    fetchImpl: async () => new Response(JSON.stringify({ message: 'rate limit' }), { status: 429 }),
  });
  assert.equal(limited.ok, false);
  assert.match(limited.message, /429/);

  const missing = await verifyBrevoApiKey({ apiKey: '', from: 'orders@vyora.example' });
  assert.equal(missing.ok, false);
  assert.equal(missing.configured, false);
});

test('server integration: Brevo delivers customer order_confirmed and admin_new_order with retries, idempotency, and secret redaction', async () => {
  const databasePath = join(projectRoot, 'data', 'isolated-test', `brevo-integration-${process.pid}-${Date.now()}.sqlite`);
  const qaPreload = join(tmpdir(), `tsx-qa-brevo-${process.pid}.cjs`);
  const port = 34000 + Math.floor(Math.random() * 16000);
  const baseUrl = `http://127.0.0.1:${port}/api`;
  const testApiKey = 'xkeysib-integration-secret-key-987654';
  const capturedEmails = [];
  let accountChecks = 0;
  let nextSendBehavior = 'ok';
  let server;
  let mockBrevo;
  let serverOutput = '';

  try {
    writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    mockBrevo = createServer(async (request, response) => {
      const send = (statusCode, value) => {
        response.writeHead(statusCode, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(value));
      };
      if (request.method === 'GET' && request.url === '/v3/account') {
        accountChecks += 1;
        if (request.headers['api-key'] !== testApiKey) return send(401, { message: 'Key not found' });
        return send(200, { email: 'owner@vyora.example' });
      }
      if (request.method === 'POST' && request.url === '/v3/smtp/email') {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (nextSendBehavior === 'transient-once') {
          nextSendBehavior = 'ok';
          return send(503, { message: 'Temporary relay error' });
        }
        if (nextSendBehavior === 'permanent-403') {
          nextSendBehavior = 'ok';
          return send(403, { message: `Sender unverified for key ${testApiKey}` });
        }
        capturedEmails.push({ headers: request.headers, body });
        return send(201, { messageId: `<brevo.${capturedEmails.length}@smtp-relay.mailin.fr>` });
      }
      return send(404, { message: 'Not found' });
    });

    await new Promise((resolveListen, rejectListen) => {
      mockBrevo.once('error', rejectListen);
      mockBrevo.listen(0, '127.0.0.1', resolveListen);
    });
    const mockAddr = mockBrevo.address();
    assert.ok(mockAddr && typeof mockAddr === 'object');

    // Non-loopback test URL must fail closed on startup
    const rejectedStartup = await new Promise((resolveExit) => {
      const badServer = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
        cwd: projectRoot,
        env: {
          ...process.env,
          NODE_ENV: 'test',
          VYORA_TEST_MODE: '1',
          VYORA_TEST_BREVO_API_URL: 'https://api.brevo.com/v3',
          DATABASE_PATH: join(projectRoot, 'data', 'isolated-test', `brevo-bad-${process.pid}.sqlite`),
          PORT: String(port + 1),
          API_PORT: String(port + 1),
        },
        stdio: 'ignore',
      });
      badServer.once('exit', (code) => resolveExit(code));
    });
    assert.notEqual(rejectedStartup, 0, 'Non-loopback VYORA_TEST_BREVO_API_URL must be rejected');

    server = spawn(process.execPath, [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        NOTIFICATION_WORKER_ENABLED: 'true',
        NOTIFICATION_WORKER_START_DELAY_MS: '0',
        VYORA_TEST_NOTIFICATION_POLL_MS: '50',
        VYORA_TEST_NOTIFICATION_RETRY_BASE_MS: '50',
        EMAIL_PROVIDER: 'brevo',
        BREVO_API_KEY: testApiKey,
        BREVO_FROM: 'VYORA Concierge <orders@vyora-test.example>',
        VYORA_TEST_BREVO_API_URL: `http://127.0.0.1:${mockAddr.port}/v3`,
        DATABASE_PATH: databasePath,
        ADMIN_EMAIL: 'brevo-admin@vyora.invalid',
        PORT: String(port),
        API_PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });
    server.stderr.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk; });

    let ready = false;
    for (let i = 0; i < 120; i += 1) {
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
        // wait for server
      }
      await delay(200);
    }
    assert.ok(ready, `Isolated server did not start.\n${serverOutput}`);

    const call = async (path, { token, method = 'GET', body } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, payload: await response.json() };
    };

    const signup = async (name, email) => {
      const res = await call('/auth/signup', {
        method: 'POST',
        body: { name, email, password: 'QA-only-password-123!' },
      });
      assert.equal(res.status, 201, JSON.stringify(res.payload));
      return res.payload.sessionToken;
    };

    const adminToken = await signup('Brevo Admin', 'brevo-admin@vyora.invalid');
    const customerToken = await signup('Brevo Customer', 'brevo-customer@vyora.invalid');

    // 1. Settings report brevo active
    const settingsRes = await call('/admin/notification-settings', { token: adminToken });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.payload.providers.emailProvider, 'brevo');
    assert.equal(settingsRes.payload.providers.brevoConfigured, true);
    assert.equal(settingsRes.payload.providers.emailConfigured, true);

    // Wait for async welcome email from customer signup before checking verify sends nothing
    const welcomeDeadline = Date.now() + 3000;
    while (capturedEmails.length < 1 && Date.now() < welcomeDeadline) {
      await delay(50);
    }

    // 2. Verify endpoint uses GET /v3/account without sending an email
    const emailsBeforeVerify = capturedEmails.length;
    const verifyRes = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'email', mode: 'verify' },
    });
    assert.equal(verifyRes.status, 200, JSON.stringify(verifyRes.payload));
    assert.equal(verifyRes.payload.provider, 'brevo');
    assert.equal(accountChecks, 1);
    assert.equal(capturedEmails.length, emailsBeforeVerify);

    // 3. Place a COD order -> sends customer order_confirmed AND admin_new_order via Brevo
    const catalog = await call('/products', { token: customerToken });
    const product = catalog.payload.find((p) => p.isActive && p.stockQuantity > 2);
    assert.ok(product, 'Need an active in-stock product');
    assert.equal(
      (await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: product.id, quantity: 1 } })).status,
      201
    );

    const idemKey = `brevo-order-${Date.now()}`;
    const orderBody = {
      address: {
        id: 'addr-brevo-1',
        fullName: 'Brevo Customer',
        phone: '9876543210',
        pincode: '411001',
        city: 'Pune',
        state: 'Maharashtra',
        street: '10 Atelier Lane',
        type: 'Home',
        isDefault: true,
      },
      paymentMethod: 'COD',
      deliverySpeed: 'standard',
      idempotencyKey: idemKey,
    };

    const placed = await call('/orders', { token: customerToken, method: 'POST', body: orderBody });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    const order = placed.payload.order;

    // Duplicate order replay must NOT create a second order or email
    const replay = await call('/orders', { token: customerToken, method: 'POST', body: orderBody });
    assert.equal(replay.status, 200);
    assert.equal(replay.payload.order.id, order.id);

    const waitForDelivery = async (eventType, audience, status, targetOrderId) => {
      const until = Date.now() + 6000;
      let observed = [];
      while (Date.now() < until) {
        const hist = await call('/admin/notification-deliveries', { token: adminToken });
        observed = hist.payload.deliveries.filter(
          (d) => d.eventType === eventType && d.audience === audience && d.channel === 'email' && d.entityId === targetOrderId
        );
        const match = observed.find((d) => d.status === status);
        if (match) return match;
        await delay(60);
      }
      assert.fail(`Timed out waiting for ${eventType}/${audience}/${status} on ${targetOrderId}; observed=${JSON.stringify(observed)}`);
    };

    const customerDelivery = await waitForDelivery('order_confirmed', 'customer', 'sent', order.id);
    const adminDelivery = await waitForDelivery('admin_new_order', 'admin', 'sent', order.id);

    assert.match(customerDelivery.providerMessageId, /^<brevo\.\d+@smtp-relay\.mailin\.fr>$/);
    assert.match(adminDelivery.providerMessageId, /^<brevo\.\d+@smtp-relay\.mailin\.fr>$/);

    const customerEmail = capturedEmails.find((e) => e.body.to?.[0]?.email === 'brevo-customer@vyora.invalid' && e.body.subject.includes(order.id));
    const adminEmail = capturedEmails.find((e) => e.body.to?.[0]?.email === 'brevo-admin@vyora.invalid' && e.body.subject.includes(order.id));
    assert.ok(customerEmail, 'Customer must receive order_confirmed email via Brevo');
    assert.ok(adminEmail, 'Admin must receive admin_new_order email via Brevo');
    assert.equal(customerEmail.headers['api-key'], testApiKey);
    assert.equal(customerEmail.headers.authorization, undefined);
    assert.deepEqual(customerEmail.body.sender, { name: 'VYORA Concierge', email: 'orders@vyora-test.example' });
    assert.ok(customerEmail.body.htmlContent.includes('#5B112B'));
    assert.ok(customerEmail.body.textContent.includes(`Order ID: ${order.id}`));
    assert.match(customerEmail.body.headers?.idempotencyKey || '', /^[0-9a-f-]{36}$/i);
    assert.notEqual(customerEmail.body.headers?.idempotencyKey, adminEmail.body.headers?.idempotencyKey);

    // Exactly one order_confirmed and one admin_new_order email sent despite replay
    assert.equal(capturedEmails.filter((e) => e.body.to?.[0]?.email === 'brevo-customer@vyora.invalid' && e.body.subject.includes(order.id)).length, 1);
    assert.equal(capturedEmails.filter((e) => e.body.to?.[0]?.email === 'brevo-admin@vyora.invalid' && e.body.subject.includes(order.id)).length, 1);

    // 4. Transient 503 retries automatically and succeeds
    nextSendBehavior = 'transient-once';
    assert.equal(
      (await call('/cart/items', { token: customerToken, method: 'POST', body: { productId: product.id, quantity: 1 } })).status,
      201
    );
    const retryOrderRes = await call('/orders', {
      token: customerToken,
      method: 'POST',
      body: { ...orderBody, idempotencyKey: `brevo-retry-${Date.now()}` },
    });
    assert.equal(retryOrderRes.status, 201);
    const retryOrderId = retryOrderRes.payload.order.id;
    const retriedCustomer = await waitForDelivery('order_confirmed', 'customer', 'sent', retryOrderId);
    assert.ok(retriedCustomer.attemptCount >= 1);

    // 5. Permanent 403 does not leak BREVO_API_KEY
    nextSendBehavior = 'permanent-403';
    const failSendRes = await call('/admin/notification-test', {
      token: adminToken,
      method: 'POST',
      body: { channel: 'email', mode: 'send', recipient: 'owner@vyora.example' },
    });
    assert.equal(failSendRes.status, 502);
    assert.equal(failSendRes.payload.error.includes(testApiKey), false);
    assert.match(failSendRes.payload.error, /BREVO_FROM/);
  } finally {
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise((r) => server.once('exit', r));
    }
    if (mockBrevo) {
      await new Promise((r) => mockBrevo.close(r));
    }
    for (const file of [databasePath, `${databasePath}-shm`, `${databasePath}-wal`, qaPreload, join(projectRoot, 'data', 'isolated-test', `brevo-bad-${process.pid}.sqlite`)]) {
      if (existsSync(file)) rmSync(file, { force: true });
    }
  }
});
