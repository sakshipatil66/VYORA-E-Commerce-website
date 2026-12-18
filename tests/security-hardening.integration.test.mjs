import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import tls, { createServer as createTlsServer } from 'node:tls';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import netlifyApiHandler from '../netlify/functions/api.mjs';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const startServerProcess = async ({ env, dbPath }) => {
  const port = await new Promise((resolvePort, rejectPort) => {
    const probe = createNetServer();
    probe.once('error', rejectPort);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const chosen = typeof address === 'object' && address ? address.port : 0;
      probe.close((closeErr) => (closeErr ? rejectPort(closeErr) : resolvePort(chosen)));
    });
  });
  const qaPreload = join(tmpdir(), `tsx-qa-sec-${process.pid}-${port}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  let output = '';
  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
      DATABASE_PATH: dbPath,
      PORT: String(port),
      API_PORT: String(port),
      ...env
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
    } catch { /* waiting for server startup */ }
    await delay(200);
  }
  assert.ok(ready, `Server failed to start on ${origin}.\n${output}`);

  const stop = async ({ preserveDb = false } = {}) => {
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await Promise.race([
        new Promise((resolveExit) => server.once('exit', resolveExit)),
        delay(5000)
      ]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    if (!preserveDb) cleanupSqliteFiles(dbPath);
    if (existsSync(qaPreload)) rmSync(qaPreload, { force: true });
  };

  return { origin, baseUrl: `${origin}/api`, stop };
};

test('API rate limits, Netlify proxy forwarding/spoofing protection, and CSRF checks', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `security-rate-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test'
    }
  });

  const previousApiUrl = process.env.VYORA_API_URL;
  try {
    const apiCall = async (path, { method = 'GET', token, ip, body } = {}) => {
      const response = await fetch(`${server.baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(ip ? { 'X-Forwarded-For': ip } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
      const payload = await response.json().catch(() => ({}));
      return { status: response.status, headers: response.headers, payload };
    };

    // 0. Safe public catalog read returns 200 while protected customer/mutation/payment routes reject unauthenticated calls (401)
    assert.equal((await apiCall('/products', { ip: '203.0.113.11' })).status, 200);
    assert.equal((await apiCall('/cart', { ip: '203.0.113.11' })).status, 401);
    assert.equal((await apiCall('/wishlist', { ip: '203.0.113.11' })).status, 401);
    assert.equal((await apiCall('/orders', { ip: '203.0.113.11' })).status, 401);
    assert.equal((await apiCall('/payments/config', { ip: '203.0.113.11' })).status, 401);
    assert.equal((await apiCall('/contact/inquiries', {
      method: 'POST',
      ip: '203.0.113.10',
      body: { name: 'Unauth', email: 'unauth@vyora.invalid', subject: 'Test', message: 'Blocked unauthenticated' }
    })).status, 401);
    assert.equal((await apiCall('/coupons/validate', {
      method: 'POST',
      ip: '203.0.113.11',
      body: { code: 'UNKNOWN_0', items: [] }
    })).status, 401);

    // 1. Contact inquiries rate limit (5 / 15 min per IP, authenticated)
    const contactSignup = await apiCall('/auth/signup', {
      method: 'POST',
      ip: '203.0.113.9',
      body: { name: 'Contact QA', email: 'contact-qa@vyora.invalid', password: 'StrongPassword123!' }
    });
    assert.equal(contactSignup.status, 201);
    const contactToken = contactSignup.payload.sessionToken;

    const contactIp = '203.0.113.10';
    for (let i = 1; i <= 5; i += 1) {
      const res = await apiCall('/contact/inquiries', {
        method: 'POST',
        token: contactToken,
        ip: contactIp,
        body: {
          name: 'QA Shopper',
          email: `shopper${i}@vyora.invalid`,
          subject: 'Order timing question',
          message: 'Checking delivery schedule for festival order.'
        }
      });
      assert.equal(res.status, 201, `Contact inquiry #${i} should succeed`);
      assert.equal(res.headers.get('x-ratelimit-limit'), '5');
      assert.equal(res.headers.get('x-ratelimit-remaining'), String(5 - i));
    }
    const contactBlocked = await apiCall('/contact/inquiries', {
      method: 'POST',
      token: contactToken,
      ip: contactIp,
      body: {
        name: 'QA Shopper',
        email: 'shopper6@vyora.invalid',
        subject: 'Order timing question',
        message: 'Checking delivery schedule for festival order.'
      }
    });
    assert.equal(contactBlocked.status, 429);
    assert.ok(Number(contactBlocked.headers.get('retry-after')) >= 1, '429 response must include Retry-After');

    // 2. Coupon validation rate limits: per-user buckets across authenticated customers on the same IP
    const sharedCouponIp = '203.0.113.11';
    const couponSignup1 = await apiCall('/auth/signup', {
      method: 'POST',
      ip: '203.0.113.12',
      body: { name: 'Coupon User 1', email: 'coupon-user-1@vyora.invalid', password: 'StrongPassword123!' }
    });
    assert.equal(couponSignup1.status, 201);
    const couponToken1 = couponSignup1.payload.sessionToken;

    for (let i = 1; i <= 25; i += 1) {
      const res = await apiCall('/coupons/validate', {
        method: 'POST',
        token: couponToken1,
        ip: sharedCouponIp,
        body: { code: `UNKNOWN_${i}`, items: [] }
      });
      assert.notEqual(res.status, 429, `Coupon check #${i} should not be throttled`);
    }
    const coupon1Blocked = await apiCall('/coupons/validate', {
      method: 'POST',
      token: couponToken1,
      ip: sharedCouponIp,
      body: { code: 'UNKNOWN_26', items: [] }
    });
    assert.equal(coupon1Blocked.status, 429);
    assert.ok(Number(coupon1Blocked.headers.get('retry-after')) >= 1);

    // Second authenticated customer on the same IP gets an independent user bucket
    const couponSignup = await apiCall('/auth/signup', {
      method: 'POST',
      ip: '203.0.113.12',
      body: { name: 'Coupon User', email: 'coupon-user@vyora.invalid', password: 'StrongPassword123!' }
    });
    assert.equal(couponSignup.status, 201);
    const couponToken = couponSignup.payload.sessionToken;

    for (let i = 1; i <= 25; i += 1) {
      const res = await apiCall('/coupons/validate', {
        method: 'POST',
        token: couponToken,
        ip: sharedCouponIp,
        body: { code: `AUTH_UNKNOWN_${i}`, items: [] }
      });
      assert.notEqual(res.status, 429, `Authenticated coupon check #${i} must use independent user bucket`);
    }
    const authCouponBlocked = await apiCall('/coupons/validate', {
      method: 'POST',
      token: couponToken,
      ip: sharedCouponIp,
      body: { code: 'AUTH_UNKNOWN_26', items: [] }
    });
    assert.equal(authCouponBlocked.status, 429);
    assert.ok(Number(authCouponBlocked.headers.get('retry-after')) >= 1);

    // 3. Return submission rate limit (10 / 15 min per user)
    for (let i = 1; i <= 10; i += 1) {
      const res = await apiCall('/returns', {
        method: 'POST',
        token: couponToken,
        ip: '203.0.113.13',
        body: { orderId: `MISSING-${i}`, reason: 'damaged', items: [{ productId: 'vyo-1', quantity: 1 }] }
      });
      assert.equal(res.status, 404, `Return attempt #${i} should pass rate limiter and reach order lookup`);
    }
    const returnBlocked = await apiCall('/returns', {
      method: 'POST',
      token: couponToken,
      ip: '203.0.113.13',
      body: { orderId: 'MISSING-11', reason: 'damaged', items: [{ productId: 'vyo-1', quantity: 1 }] }
    });
    assert.equal(returnBlocked.status, 429);
    assert.ok(Number(returnBlocked.headers.get('retry-after')) >= 1);

    // 4. Auth rate limits across signup, password change, and login (20 / 15 min per IP)
    const authIp = '203.0.113.14';
    const authUserSignup = await apiCall('/auth/signup', {
      method: 'POST',
      ip: authIp,
      body: { name: 'Auth Limit User', email: 'auth-limit@vyora.invalid', password: 'InitialPassword123!' }
    });
    assert.equal(authUserSignup.status, 201);
    const pwdChanged = await apiCall('/auth/password', {
      method: 'POST',
      token: authUserSignup.payload.sessionToken,
      ip: authIp,
      body: { currentPassword: 'InitialPassword123!', newPassword: 'UpdatedPassword123!' }
    });
    assert.equal(pwdChanged.status, 200);
    const updatedToken = pwdChanged.payload.sessionToken;

    for (let i = 1; i <= 18; i += 1) {
      const attempt = await apiCall('/auth/login', {
        method: 'POST',
        ip: authIp,
        body: { identity: `auth-limit-${i}@vyora.invalid`, password: 'WrongPassword123!' }
      });
      assert.equal(attempt.status, 401, `Login attempt #${i + 2} should reach credential check`);
    }

    const loginBlocked = await apiCall('/auth/login', {
      method: 'POST',
      ip: authIp,
      body: { identity: 'auth-limit@vyora.invalid', password: 'UpdatedPassword123!' }
    });
    assert.equal(loginBlocked.status, 429);
    assert.ok(Number(loginBlocked.headers.get('retry-after')) >= 1);

    const signupBlocked = await apiCall('/auth/signup', {
      method: 'POST',
      ip: authIp,
      body: { name: 'Blocked', email: 'blocked-signup@vyora.invalid', password: 'StrongPassword123!' }
    });
    assert.equal(signupBlocked.status, 429);
    assert.ok(Number(signupBlocked.headers.get('retry-after')) >= 1);

    const passwordBlocked = await apiCall('/auth/password', {
      method: 'POST',
      token: updatedToken,
      ip: authIp,
      body: { currentPassword: 'UpdatedPassword123!', newPassword: 'AnotherPassword123!' }
    });
    assert.equal(passwordBlocked.status, 429);
    assert.ok(Number(passwordBlocked.headers.get('retry-after')) >= 1);

    // 5. Netlify proxy forwarding, spoofing protection, cookie & CSRF enforcement
    process.env.VYORA_API_URL = server.origin;
    const proxySiteOrigin = 'https://vyora-storefront.netlify.app';
    const proxyTrustedIp = '198.51.100.77';

    // 5a. Login through proxy preserves Set-Cookie and forwards trusted client IP despite spoofed XFF
    const proxyLoginRes = await netlifyApiHandler(
      new Request(`${proxySiteOrigin}/api/auth/login`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: proxySiteOrigin,
          referer: `${proxySiteOrigin}/account`,
          'x-forwarded-for': '10.0.0.99',
          'x-real-ip': '10.0.0.99',
          'x-forwarded-host': 'attacker.example'
        },
        body: JSON.stringify({ identity: 'auth-limit@vyora.invalid', password: 'UpdatedPassword123!' })
      }),
      { ip: proxyTrustedIp }
    );
    assert.equal(proxyLoginRes.status, 200);
    const setCookieHeader = proxyLoginRes.headers.get('set-cookie') || '';
    const sessionPairMatch = setCookieHeader.match(/vyora_session=[^;]+/);
    assert.ok(sessionPairMatch, 'Netlify proxy must forward vyora_session cookie');
    const cookieHeader = sessionPairMatch[0];

    // 5b. Cookie-authenticated same-origin POST passes CSRF check using forwarded Origin + derived X-Forwarded-Host
    const catalogRes = await apiCall('/products', { token: couponToken });
    const activeProduct = catalogRes.payload.find((product) => product.isActive && product.stockQuantity > 0);
    assert.ok(activeProduct);

    const sameOriginCartRes = await netlifyApiHandler(
      new Request(`${proxySiteOrigin}/api/cart/items`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader,
          origin: proxySiteOrigin,
          referer: `${proxySiteOrigin}/shop`
        },
        body: JSON.stringify({ productId: activeProduct.id, quantity: 1 })
      }),
      { ip: proxyTrustedIp }
    );
    assert.equal(sameOriginCartRes.status, 201);

    // 5c. Cross-site cookie POST is blocked even when attacker injects spoofed X-Forwarded-Host / X-Requested-With
    const crossSiteCartRes = await netlifyApiHandler(
      new Request(`${proxySiteOrigin}/api/cart/items`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader,
          origin: 'https://evil.example',
          referer: 'https://evil.example/exploit.html',
          'x-forwarded-host': 'evil.example',
          'x-requested-with': 'XMLHttpRequest'
        },
        body: JSON.stringify({ productId: activeProduct.id, quantity: 1 })
      }),
      { ip: proxyTrustedIp }
    );
    assert.equal(crossSiteCartRes.status, 403, 'Spoofed proxy headers must not bypass CSRF protection');

    // 5d. Client cannot bypass IP rate limits through Netlify proxy by rotating spoofed X-Forwarded-For headers
    for (let i = 1; i <= 5; i += 1) {
      const res = await netlifyApiHandler(
        new Request(`${proxySiteOrigin}/api/contact/inquiries`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            cookie: cookieHeader,
            origin: proxySiteOrigin,
            'x-forwarded-for': `192.0.2.${i}`,
            'x-real-ip': `192.0.2.${i}`
          },
          body: JSON.stringify({
            name: 'Proxy User',
            email: `proxy${i}@vyora.invalid`,
            subject: 'Proxy check',
            message: 'Testing trusted client IP preservation behind Netlify proxy.'
          })
        }),
        { ip: proxyTrustedIp }
      );
      assert.equal(res.status, 201);
    }
    const proxySpoofBlocked = await netlifyApiHandler(
      new Request(`${proxySiteOrigin}/api/contact/inquiries`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader,
          origin: proxySiteOrigin,
          'x-forwarded-for': '192.0.2.250',
          'x-real-ip': '192.0.2.250'
        },
        body: JSON.stringify({
          name: 'Proxy User',
          email: 'proxy6@vyora.invalid',
          subject: 'Proxy check',
          message: 'Sixth attempt with rotated spoofed XFF must still hit 429.'
        })
      }),
      { ip: proxyTrustedIp }
    );
    assert.equal(proxySpoofBlocked.status, 429);
    assert.ok(Number(proxySpoofBlocked.headers.get('retry-after')) >= 1);
  } finally {
    if (previousApiUrl === undefined) delete process.env.VYORA_API_URL;
    else process.env.VYORA_API_URL = previousApiUrl;
    await server.stop();
  }
});

test('RAZORPAY_MODE guards and production DATABASE_PATH fail-closed startup checks', async () => {
  const qaPreload = join(tmpdir(), `tsx-qa-rzp-${process.pid}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
  const nodeOpts = [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' ');

  try {
    // 1. Invalid RAZORPAY_MODE fails closed on startup
    const invalidMode = spawnSync(process.execPath, [tsxCli, 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: nodeOpts,
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        RAZORPAY_MODE: 'staging_invalid',
        DATABASE_PATH: join(projectRoot, 'data', 'isolated-test', `invalid-mode-${process.pid}.sqlite`)
      },
      encoding: 'utf8',
      timeout: 8000
    });
    assert.notEqual(invalidMode.status, 0);
    assert.match(invalidMode.stderr, /RAZORPAY_MODE must be either "test" or "live"/);

    // 2. RAZORPAY_MODE=live fails closed in isolated VYORA_TEST_MODE=1
    const liveInTest = spawnSync(process.execPath, [tsxCli, 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: nodeOpts,
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        RAZORPAY_MODE: 'live',
        DATABASE_PATH: join(projectRoot, 'data', 'isolated-test', `live-in-test-${process.pid}.sqlite`)
      },
      encoding: 'utf8',
      timeout: 8000
    });
    assert.notEqual(liveInTest.status, 0);
    assert.match(liveInTest.stderr, /RAZORPAY_MODE=live cannot be used when VYORA_TEST_MODE=1/);

    // 3. NODE_ENV=production with ephemeral /tmp/vyora DATABASE_PATH fails closed on startup
    const missingProdDb = spawnSync(process.execPath, [tsxCli, 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: nodeOpts,
        NODE_ENV: 'production',
        VYORA_TEST_MODE: '',
        DATABASE_URL: '',
        DATABASE_PATH: '/tmp/vyora/vyora.sqlite'
      },
      encoding: 'utf8',
      timeout: 8000
    });
    assert.notEqual(missingProdDb.status, 0);
    assert.match(missingProdDb.stderr, /Refusing to start in production with ephemeral \/tmp\/vyora SQLite storage/);
  } finally {
    if (existsSync(qaPreload)) rmSync(qaPreload, { force: true });
  }

  // 4. RAZORPAY_MODE=test rejects live keys (rzp_live_*) without touching production DB or making payments
  const testModeDb = join(tmpdir(), `vyora-rzp-test-${process.pid}-${Date.now()}.sqlite`);
  const testModeServer = await startServerProcess({
    dbPath: testModeDb,
    env: {
      NODE_ENV: 'development',
      VYORA_TEST_MODE: '0',
      RAZORPAY_MODE: 'test',
      RAZORPAY_KEY_ID: 'rzp_live_DummyRejectedInTestMode123',
      RAZORPAY_KEY_SECRET: 'dummy_non_operational_secret'
    }
  });
  try {
    assert.equal((await fetch(`${testModeServer.baseUrl}/payments/config`)).status, 401);
    const signupRes = await fetch(`${testModeServer.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Rzp Test Guard', email: 'rzp-test-guard@vyora.invalid', password: 'StrongPassword#2026' })
    });
    assert.equal(signupRes.status, 201);
    const { sessionToken } = await signupRes.json();

    const res = await fetch(`${testModeServer.baseUrl}/payments/config`, {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.configured, false);
    assert.equal(payload.mode, 'test');
    assert.equal(payload.keyId, null);
    assert.match(payload.error, /valid Razorpay Test Mode key beginning with rzp_test_/);
  } finally {
    await testModeServer.stop();
  }

  // 5. RAZORPAY_MODE=live rejects test keys (rzp_test_*) without making any gateway calls
  const liveModeDb = join(tmpdir(), `vyora-rzp-live-reject-${process.pid}-${Date.now()}.sqlite`);
  const liveModeServer = await startServerProcess({
    dbPath: liveModeDb,
    env: {
      NODE_ENV: 'development',
      VYORA_TEST_MODE: '0',
      RAZORPAY_MODE: 'live',
      RAZORPAY_KEY_ID: 'rzp_test_DummyRejectedInLiveMode123',
      RAZORPAY_KEY_SECRET: 'dummy_non_operational_secret'
    }
  });
  try {
    const signupRes = await fetch(`${liveModeServer.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Rzp Live Guard', email: 'rzp-live-guard@vyora.invalid', password: 'StrongPassword#2026' })
    });
    assert.equal(signupRes.status, 201);
    const { sessionToken } = await signupRes.json();

    const res = await fetch(`${liveModeServer.baseUrl}/payments/config`, {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.configured, false);
    assert.equal(payload.mode, 'live');
    assert.equal(payload.keyId, null);
    assert.match(payload.error, /valid Razorpay Live Mode key beginning with rzp_live_/);
  } finally {
    await liveModeServer.stop();
  }
});

test('Shared proxy secret, ALLOWED_ORIGINS allowlist, and anti-spoofing client IP resolution', async () => {
  const qaPreload = join(tmpdir(), `tsx-qa-origins-${process.pid}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
  const nodeOpts = [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' ');

  try {
    const wildcardOriginCheck = spawnSync(process.execPath, [tsxCli, 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: nodeOpts,
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        ALLOWED_ORIGINS: '*',
        DATABASE_PATH: join(projectRoot, 'data', 'isolated-test', `wildcard-origins-${process.pid}.sqlite`)
      },
      encoding: 'utf8',
      timeout: 8000
    });
    assert.notEqual(wildcardOriginCheck.status, 0);
    assert.match(wildcardOriginCheck.stderr, /ALLOWED_ORIGINS cannot contain wildcard/);
  } finally {
    if (existsSync(qaPreload)) rmSync(qaPreload, { force: true });
  }

  const dbPath = join(projectRoot, 'data', 'isolated-test', `security-proxy-${process.pid}-${Date.now()}.sqlite`);
  const proxySecret = 'qa-only-shared-proxy-secret-value';
  const allowedSiteOrigin = 'https://vyora-storefront.netlify.app';
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test',
      VYORA_PROXY_SECRET: proxySecret,
      ALLOWED_ORIGINS: allowedSiteOrigin
    }
  });

  const previousApiUrl = process.env.VYORA_API_URL;
  const previousProxySecret = process.env.VYORA_PROXY_SECRET;
  try {
    // 1. Direct health probe succeeds without proxy secret
    const healthRes = await fetch(`${server.baseUrl}/health`);
    assert.equal(healthRes.status, 200);

    // 2. Direct unauthenticated API calls (no proxy secret or wrong proxy secret) are rejected with 403
    const directMissingSecret = await fetch(`${server.baseUrl}/products`);
    assert.equal(directMissingSecret.status, 403);
    const directWrongSecret = await fetch(`${server.baseUrl}/products`, {
      headers: { 'X-Vyora-Proxy-Secret': 'wrong-secret' }
    });
    assert.equal(directWrongSecret.status, 403);

    // 3. Direct call with invalid Origin is rejected even on GET /health
    const blockedHealthOrigin = await fetch(`${server.baseUrl}/health`, {
      headers: { Origin: 'https://untrusted.example' }
    });
    assert.equal(blockedHealthOrigin.status, 403);

    // 4. Verified proxy requests pass, while unauthorized browser origins are rejected
    process.env.VYORA_API_URL = server.origin;
    process.env.VYORA_PROXY_SECRET = proxySecret;

    const evilOriginViaProxy = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/products`, {
        method: 'GET',
        headers: { origin: 'https://evil.example' }
      }),
      { ip: '198.51.100.88' }
    );
    assert.equal(evilOriginViaProxy.status, 403);

    const signupViaProxy = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/auth/signup`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: allowedSiteOrigin
        },
        body: JSON.stringify({
          name: 'Proxy Customer',
          email: 'proxy-customer@vyora.invalid',
          password: 'StrongPassword#2026'
        })
      }),
      { ip: '198.51.100.88' }
    );
    assert.equal(signupViaProxy.status, 201);
    const proxySession = await signupViaProxy.json();

    const publicProductsViaProxy = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/products`, {
        method: 'GET',
        headers: { origin: allowedSiteOrigin }
      }),
      { ip: '198.51.100.88' }
    );
    assert.equal(publicProductsViaProxy.status, 200);

    const unauthGetViaProxy = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/orders`, {
        method: 'GET',
        headers: { origin: allowedSiteOrigin }
      }),
      { ip: '198.51.100.88' }
    );
    assert.equal(unauthGetViaProxy.status, 401);

    const allowedGetViaProxy = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/orders`, {
        method: 'GET',
        headers: {
          origin: allowedSiteOrigin,
          authorization: `Bearer ${proxySession.sessionToken}`
        }
      }),
      { ip: '198.51.100.88' }
    );
    assert.equal(allowedGetViaProxy.status, 200);

    // 5. Client attempting to spoof X-Vyora-Proxy-Secret / X-Forwarded-For / X-Nf-Client-Connection-Ip through Netlify
    // cannot bypass rate limit for their actual context.ip (198.51.100.88)
    for (let i = 1; i <= 5; i += 1) {
      const res = await netlifyApiHandler(
        new Request(`${allowedSiteOrigin}/api/contact/inquiries`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${proxySession.sessionToken}`,
            origin: allowedSiteOrigin,
            referer: `${allowedSiteOrigin}/contact`,
            'x-vyora-proxy-secret': 'spoofed',
            'x-forwarded-for': `203.0.113.${i}`,
            'x-nf-client-connection-ip': `203.0.113.${i}`
          },
          body: JSON.stringify({
            name: 'Trusted Proxy User',
            email: `trusted${i}@vyora.invalid`,
            subject: 'Order delivery check',
            message: 'Confirming proxy client IP isolation under shared secret.'
          })
        }),
        { ip: '198.51.100.88' }
      );
      assert.equal(res.status, 201);
    }
    const sixthBlocked = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/contact/inquiries`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${proxySession.sessionToken}`,
          origin: allowedSiteOrigin,
          'x-forwarded-for': '203.0.113.200'
        },
        body: JSON.stringify({
          name: 'Trusted Proxy User',
          email: 'trusted6@vyora.invalid',
          subject: 'Order delivery check',
          message: 'Sixth attempt must hit 429 on context.ip 198.51.100.88.'
        })
      }),
      { ip: '198.51.100.88' }
    );
    assert.equal(sixthBlocked.status, 429);

    // Distinct client IP through the same verified proxy gets its own bucket
    const distinctClientRes = await netlifyApiHandler(
      new Request(`${allowedSiteOrigin}/api/contact/inquiries`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${proxySession.sessionToken}`,
          origin: allowedSiteOrigin
        },
        body: JSON.stringify({
          name: 'Second Client',
          email: 'second@vyora.invalid',
          subject: 'Product inquiry',
          message: 'Distinct client IP behind Netlify proxy must not be throttled.'
        })
      }),
      { ip: '198.51.100.89' }
    );
    assert.equal(distinctClientRes.status, 201);
  } finally {
    if (previousApiUrl === undefined) delete process.env.VYORA_API_URL;
    else process.env.VYORA_API_URL = previousApiUrl;
    if (previousProxySecret === undefined) delete process.env.VYORA_PROXY_SECRET;
    else process.env.VYORA_PROXY_SECRET = previousProxySecret;
    await server.stop();
  }
});

test('Production mode fails closed for simulated payments, missing Razorpay live credentials, and unconfigured forgot-password SMTP', async () => {
  const prodDb = join(tmpdir(), `vyora-prod-guard-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath: prodDb,
    env: {
      NODE_ENV: 'production',
      VYORA_TEST_MODE: '',
      RAZORPAY_MODE: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
      SMTP_FROM: ''
    }
  });

  try {
    assert.equal((await fetch(`${server.baseUrl}/payments/config`)).status, 401);

    const signupRes = await fetch(`${server.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Prod Guard Customer',
        email: 'prod-guard@example.in',
        password: 'ProdPassword#2026'
      })
    });
    assert.equal(signupRes.status, 201);
    const { sessionToken } = await signupRes.json();
    assert.ok(sessionToken);

    const payCfgRes = await fetch(`${server.baseUrl}/payments/config`, {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    assert.equal(payCfgRes.status, 200);
    const payCfg = await payCfgRes.json();
    assert.equal(payCfg.configured, false);
    assert.equal(payCfg.simulated, false);
    assert.match(payCfg.error, /RAZORPAY_MODE is not set to "live"/i);

    const products = await fetch(`${server.baseUrl}/products`, {
      headers: { Authorization: `Bearer ${sessionToken}` }
    }).then((r) => r.json());
    const inStockProduct = (Array.isArray(products) ? products : products.products).find((p) => p.inStock && p.stockQuantity >= 2);
    assert.ok(inStockProduct);

    const addCartRes = await fetch(`${server.baseUrl}/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify({ productId: inStockProduct.id, quantity: 1 })
    });
    assert.equal(addCartRes.status, 201);

    const address = {
      type: 'Home',
      fullName: 'Prod Guard Customer',
      phone: '9822112244',
      pincode: '411004',
      city: 'Pune',
      state: 'Maharashtra',
      street: '10 Bhandarkar Road, Deccan, Pune'
    };

    const createRazorpayOrder = await fetch(`${server.baseUrl}/payments/razorpay/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify({ address, paymentMethod: 'UPI', deliverySpeed: 'standard' })
    });
    assert.equal(createRazorpayOrder.status, 503);
    const orderErr = await createRazorpayOrder.json();
    assert.match(orderErr.error, /Online payments are unavailable/i);

    const simComplete = await fetch(`${server.baseUrl}/payments/simulated/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify({ razorpayOrderId: 'order_sim_TEST', outcome: 'success', paymentMethod: 'UPI' })
    });
    assert.equal(simComplete.status, 403);

    const createOnlineOrder = await fetch(`${server.baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify({
        address,
        paymentMethod: 'UPI',
        deliverySpeed: 'standard',
        idempotencyKey: 'prod-guard-sim-reject-01',
        razorpay_order_id: 'order_sim_FAKE',
        razorpay_payment_id: 'pay_sim_FAKE',
        razorpay_signature: 'a'.repeat(64)
      })
    });
    assert.ok([403, 503].includes(createOnlineOrder.status));

    // COD remains available cleanly
    const codOrder = await fetch(`${server.baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify({
        address,
        paymentMethod: 'COD',
        deliverySpeed: 'standard',
        idempotencyKey: 'prod-guard-cod-ok-01'
      })
    });
    assert.equal(codOrder.status, 201);

    // Forgot password fails closed cleanly without SMTP and never leaks a code in production
    const forgotRes = await fetch(`${server.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'prod-guard@example.in' })
    });
    assert.equal(forgotRes.status, 503);
    const forgotPayload = await forgotRes.json();
    assert.equal(forgotPayload.simulatedVerificationCode, undefined);
  } finally {
    await server.stop();
  }
});

test('Forgot password delivers single-use expiring verification code via email adapter', async () => {
  const capturedEmails = [];
  const captureServer = createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try {
        capturedEmails.push(JSON.parse(raw));
      } catch { /* ignore */ }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise((resolveListen) => captureServer.listen(0, '127.0.0.1', resolveListen));
  const captureAddr = captureServer.address();
  const captureUrl = `http://127.0.0.1:${captureAddr.port}/send`;

  const dbPath = join(projectRoot, 'data', 'isolated-test', `forgot-smtp-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test',
      VYORA_TEST_EMAIL_CAPTURE_URL: captureUrl
    }
  });

  try {
    const signupRes = await fetch(`${server.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Reset Email Customer',
        email: 'reset-smtp@example.in',
        password: 'OldPassword#2026'
      })
    });
    assert.equal(signupRes.status, 201);

    const forgotRes = await fetch(`${server.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'reset-smtp@example.in' })
    });
    assert.equal(forgotRes.status, 200);
    const resetEmail = capturedEmails.find(
      (entry) => entry.to === 'reset-smtp@example.in' && String(entry.subject || '').includes('Password Reset')
    );
    assert.ok(resetEmail, 'Expected Password Reset verification email to be delivered');
    const codeMatch = String(resetEmail.text || '').match(/\b(\d{6})\b/);
    assert.ok(codeMatch, 'Expected 6-digit verification code in delivered reset email');
    const code = codeMatch[1];

    const resetRes = await fetch(`${server.baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identity: 'reset-smtp@example.in',
        code,
        newPassword: 'NewStrongPassword#2026'
      })
    });
    assert.equal(resetRes.status, 200);

    // Single-use enforcement: reusing the same code fails
    const reuseRes = await fetch(`${server.baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identity: 'reset-smtp@example.in',
        code,
        newPassword: 'AnotherStrongPassword#2026'
      })
    });
    assert.equal(reuseRes.status, 400);

    // New password logs in cleanly
    const loginRes = await fetch(`${server.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identity: 'reset-smtp@example.in',
        password: 'NewStrongPassword#2026'
      })
    });
    assert.equal(loginRes.status, 200);
  } finally {
    await server.stop();
    await new Promise((resolveClose) => captureServer.close(resolveClose));
  }
});

test('Stale vyora_session cookies do not block credential-authentication routes while authenticated state-changing routes remain CSRF-protected', async () => {
  const capturedEmails = [];
  const captureServer = createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try {
        capturedEmails.push(JSON.parse(raw));
      } catch { /* ignore */ }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise((resolveListen) => captureServer.listen(0, '127.0.0.1', resolveListen));
  const captureAddr = captureServer.address();
  const captureUrl = `http://127.0.0.1:${captureAddr.port}/send`;

  const allowedOrigin = 'https://vyora-storefront.netlify.app';
  const dbPath = join(projectRoot, 'data', 'isolated-test', `csrf-auth-stale-cookie-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test',
      ALLOWED_ORIGINS: allowedOrigin,
      VYORA_TEST_EMAIL_CAPTURE_URL: captureUrl
    }
  });

  const staleCookie = 'vyora_session=stale-expired-token-from-previous-deploy';

  // 1. Fresh instance (no seeded admin): POST /api/auth/admin-setup succeeds (201) even with stale cookie and no Origin/Referer
  const freshDbPath = join(tmpdir(), `vyora-csrf-admin-setup-${process.pid}-${Date.now()}.sqlite`);
  const freshServer = await startServerProcess({
    dbPath: freshDbPath,
    env: {
      NODE_ENV: 'development',
      VYORA_TEST_MODE: '0',
      RAZORPAY_MODE: 'test',
      ALLOWED_ORIGINS: allowedOrigin
    }
  });
  try {
    const adminSetupRes = await fetch(`${freshServer.baseUrl}/auth/admin-setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie
      },
      body: JSON.stringify({
        name: 'Primary Super Admin',
        email: 'csrf-admin@vyora.invalid',
        password: 'SuperAdminStrongPassword#2026'
      })
    });
    assert.equal(adminSetupRes.status, 201);
  } finally {
    await freshServer.stop();
  }

  try {
    // 2. When admin already exists, POST /api/auth/admin-setup still reaches route validation (409, not 403 CSRF)
    const existingAdminSetup = await fetch(`${server.baseUrl}/auth/admin-setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie
      },
      body: JSON.stringify({
        name: 'Primary Super Admin',
        email: 'csrf-admin@vyora.invalid',
        password: 'SuperAdminStrongPassword#2026'
      })
    });
    assert.equal(existingAdminSetup.status, 409);

    // 3. Sign up a customer (with stale cookie), then verify login with stale cookie (no Origin/Referer and allowed Origin)
    const signupRes = await fetch(`${server.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie
      },
      body: JSON.stringify({
        name: 'Stale Cookie Customer',
        email: 'stale-customer@vyora.invalid',
        password: 'CustomerPassword#2026'
      })
    });
    assert.equal(signupRes.status, 201);
    const customerCookiePair = (signupRes.headers.get('set-cookie') || '').match(/vyora_session=[^;]+/)?.[0];
    assert.ok(customerCookiePair);

    const loginNoOrigin = await fetch(`${server.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie
      },
      body: JSON.stringify({
        identity: 'stale-customer@vyora.invalid',
        password: 'CustomerPassword#2026'
      })
    });
    assert.equal(loginNoOrigin.status, 200);
    const loginCookiePair = (loginNoOrigin.headers.get('set-cookie') || '').match(/vyora_session=[^;]+/)?.[0];
    assert.ok(loginCookiePair, 'Expected session cookie from login');

    const loginAllowedOrigin = await fetch(`${server.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie,
        Origin: allowedOrigin
      },
      body: JSON.stringify({
        identity: 'stale-customer@vyora.invalid',
        password: 'CustomerPassword#2026'
      })
    });
    assert.equal(loginAllowedOrigin.status, 200);

    // 4. Disallowed Origin is still blocked by ALLOWED_ORIGINS on credential-auth routes
    const loginEvilOrigin = await fetch(`${server.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie,
        Origin: 'https://evil.example'
      },
      body: JSON.stringify({
        identity: 'stale-customer@vyora.invalid',
        password: 'CustomerPassword#2026'
      })
    });
    assert.equal(loginEvilOrigin.status, 403);
    const evilOriginPayload = await loginEvilOrigin.json();
    assert.equal(evilOriginPayload.error, 'Origin is not allowed.');

    // 5. POST /api/auth/forgot-password and /api/auth/reset-password succeed with stale cookie
    const forgotRes = await fetch(`${server.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie
      },
      body: JSON.stringify({ identity: 'stale-customer@vyora.invalid' })
    });
    assert.equal(forgotRes.status, 200);
    const resetEmail = capturedEmails.find(
      (entry) => entry.to === 'stale-customer@vyora.invalid' && String(entry.subject || '').includes('Password Reset')
    );
    const codeMatch = String(resetEmail?.text || '').match(/\b(\d{6})\b/);
    assert.ok(codeMatch);

    const resetRes = await fetch(`${server.baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staleCookie
      },
      body: JSON.stringify({
        identity: 'stale-customer@vyora.invalid',
        code: codeMatch[1],
        newPassword: 'UpdatedCustomerPassword#2026'
      })
    });
    assert.equal(resetRes.status, 200);
    const resetCookiePair = (resetRes.headers.get('set-cookie') || '').match(/vyora_session=[^;]+/)?.[0] || loginCookiePair;

    // 6. Authenticated state-changing routes remain strictly CSRF-protected when using cookie auth
    const products = await fetch(`${server.baseUrl}/products`, {
      headers: { Cookie: resetCookiePair }
    }).then((r) => r.json());
    const activeProduct = products.find((p) => p.inStock && p.stockQuantity > 0);
    assert.ok(activeProduct);

    const cartMissingOrigin = await fetch(`${server.baseUrl}/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: resetCookiePair
      },
      body: JSON.stringify({ productId: activeProduct.id, quantity: 1 })
    });
    assert.equal(cartMissingOrigin.status, 403);
    assert.equal((await cartMissingOrigin.json()).error, 'Cross-site request blocked.');

    const cartEvilOrigin = await fetch(`${server.baseUrl}/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: resetCookiePair,
        Origin: 'https://evil.example'
      },
      body: JSON.stringify({ productId: activeProduct.id, quantity: 1 })
    });
    assert.equal(cartEvilOrigin.status, 403);

    const passwordChangeMissingOrigin = await fetch(`${server.baseUrl}/auth/password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: resetCookiePair
      },
      body: JSON.stringify({
        currentPassword: 'UpdatedCustomerPassword#2026',
        newPassword: 'AnotherStrongPassword#2026'
      })
    });
    assert.equal(passwordChangeMissingOrigin.status, 403);
    assert.equal((await passwordChangeMissingOrigin.json()).error, 'Cross-site request blocked.');

    const logoutMissingOrigin = await fetch(`${server.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: resetCookiePair
      },
      body: JSON.stringify({})
    });
    assert.equal(logoutMissingOrigin.status, 403);
    assert.equal((await logoutMissingOrigin.json()).error, 'Cross-site request blocked.');

    // Same-origin cookie POST with allowed Origin continues to succeed
    const cartAllowedOrigin = await fetch(`${server.baseUrl}/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: resetCookiePair,
        Origin: allowedOrigin
      },
      body: JSON.stringify({ productId: activeProduct.id, quantity: 1 })
    });
    assert.equal(cartAllowedOrigin.status, 201);
  } finally {
    await server.stop();
    await new Promise((resolveClose) => captureServer.close(resolveClose));
  }
});

test('Production mode allows Razorpay Test Mode credentials without enabling simulated payments', async () => {
  const prodDb = join(tmpdir(), `vyora-prod-rzp-test-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath: prodDb,
    env: {
      NODE_ENV: 'production',
      VYORA_TEST_MODE: '',
      RAZORPAY_MODE: 'test',
      RAZORPAY_KEY_ID: 'rzp_test_DummyProdTestKey123',
      RAZORPAY_KEY_SECRET: 'dummy_non_operational_secret'
    }
  });

  try {
    const signupRes = await fetch(`${server.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Prod TestMode Customer',
        email: 'prod-testmode@example.in',
        password: 'ProdPassword#2026'
      })
    });
    assert.equal(signupRes.status, 201);
    const { sessionToken } = await signupRes.json();

    const payCfgRes = await fetch(`${server.baseUrl}/payments/config`, {
      headers: { Authorization: `Bearer ${sessionToken}` }
    });
    assert.equal(payCfgRes.status, 200);
    const payCfg = await payCfgRes.json();
    assert.equal(payCfg.configured, true);
    assert.equal(payCfg.mode, 'test');
    assert.equal(payCfg.simulated, false);
    assert.equal(payCfg.simulationMode, 'gateway');
    assert.equal(payCfg.keyId, 'rzp_test_DummyProdTestKey123');

    // Simulated payments remain strictly blocked in production even when RAZORPAY_MODE=test
    const simComplete = await fetch(`${server.baseUrl}/payments/simulated/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify({ razorpayOrderId: 'order_sim_TEST', outcome: 'success', paymentMethod: 'UPI' })
    });
    assert.equal(simComplete.status, 403);
  } finally {
    await server.stop();
  }
});

test('Netlify proxy forwards x-upload-filename for admin media uploads and preserves verified proxy host when x-forwarded-host is overwritten', async () => {
  const dbPath = join(tmpdir(), `vyora-netlify-media-csrf-${process.pid}-${Date.now()}.sqlite`);
  const proxySecret = 'qa-only-media-proxy-secret';
  const siteOrigin = 'https://vyora-storefront.netlify.app';
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'development',
      VYORA_TEST_MODE: '0',
      RAZORPAY_MODE: 'test',
      VYORA_PROXY_SECRET: proxySecret
    }
  });

  const previousApiUrl = process.env.VYORA_API_URL;
  const previousProxySecret = process.env.VYORA_PROXY_SECRET;
  try {
    process.env.VYORA_API_URL = server.origin;
    process.env.VYORA_PROXY_SECRET = proxySecret;

    // 1. Initialize super admin through Netlify proxy
    const setupRes = await netlifyApiHandler(
      new Request(`${siteOrigin}/api/auth/admin-setup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: siteOrigin },
        body: JSON.stringify({
          name: 'Media Admin',
          email: 'media-admin@vyora.invalid',
          password: 'SuperAdminStrongPassword#2026'
        })
      }),
      { ip: '198.51.100.55' }
    );
    assert.equal(setupRes.status, 201);
    const cookiePair = (setupRes.headers.get('set-cookie') || '').match(/vyora_session=[^;]+/)?.[0];
    assert.ok(cookiePair);

    // 2. Even if an intermediate edge proxy overwrites x-forwarded-host, verified x-vyora-forwarded-host preserves CSRF host match
    const adminCartBlocked = await fetch(`${server.baseUrl}/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: siteOrigin,
        'X-Vyora-Proxy-Secret': proxySecret,
        'X-Forwarded-Host': 'vyora-api-b2xc.onrender.com',
        'X-Vyora-Forwarded-Host': 'vyora-storefront.netlify.app'
      },
      body: JSON.stringify({ productId: 'vyo-fash-01', quantity: 1 })
    });
    assert.equal(adminCartBlocked.status, 403);

    const directOverwrittenForwardedHost = await fetch(`${server.baseUrl}/admin/coupons`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: siteOrigin,
        'X-Vyora-Proxy-Secret': proxySecret,
        'X-Forwarded-Host': 'vyora-api-b2xc.onrender.com',
        'X-Vyora-Forwarded-Host': 'vyora-storefront.netlify.app'
      },
      body: JSON.stringify({
        code: 'PROXYTEST10',
        discountType: 'percentage',
        discountValue: 10,
        minOrderValue: 1000,
        description: 'Forwarded host CSRF verification'
      })
    });
    assert.equal(directOverwrittenForwardedHost.status, 201);

    // 3. Tiny valid 1x1 PNG upload through Netlify proxy preserves x-upload-filename
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9sAAAAASUVORK5CYII=',
      'base64'
    );
    const uploadRes = await netlifyApiHandler(
      new Request(`${siteOrigin}/api/admin/media`, {
        method: 'POST',
        headers: {
          'content-type': 'image/png',
          cookie: cookiePair,
          origin: siteOrigin,
          'x-upload-filename': encodeURIComponent('silk-swatch.png')
        },
        body: png1x1
      }),
      { ip: '198.51.100.55' }
    );
    assert.equal(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    assert.equal(uploaded.asset.originalName, 'silk-swatch.png');
    assert.equal(uploaded.asset.mimeType, 'image/png');

    // 4. Fetching uploaded media through Netlify proxy requires authentication, then returns image bytes and security headers
    const unauthMediaRes = await netlifyApiHandler(
      new Request(`${siteOrigin}${uploaded.asset.url}`, { method: 'GET' }),
      { ip: '198.51.100.55' }
    );
    assert.equal(unauthMediaRes.status, 401);

    const fetchMediaRes = await netlifyApiHandler(
      new Request(`${siteOrigin}${uploaded.asset.url}`, {
        method: 'GET',
        headers: { cookie: cookiePair }
      }),
      { ip: '198.51.100.55' }
    );
    assert.equal(fetchMediaRes.status, 200);
    assert.equal(fetchMediaRes.headers.get('content-type'), 'image/png');
    assert.equal(fetchMediaRes.headers.get('x-content-type-options'), 'nosniff');
  } finally {
    if (previousApiUrl === undefined) delete process.env.VYORA_API_URL;
    else process.env.VYORA_API_URL = previousApiUrl;
    if (previousProxySecret === undefined) delete process.env.VYORA_PROXY_SECRET;
    else process.env.VYORA_PROXY_SECRET = previousProxySecret;
    await server.stop();
  }
});

test('Per-account login lockout blocks brute-force attempts across rotating IPs and admin accounts cannot perform customer shopping mutations', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `security-lockout-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test'
    }
  });
  try {
    const apiCall = async (path, { method = 'GET', body, token, ip } = {}) => {
      const headers = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = `Bearer ${token}`;
      if (ip) headers['X-Forwarded-For'] = ip;
      const response = await fetch(`${server.baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      return {
        status: response.status,
        headers: response.headers,
        payload: await response.json().catch(() => ({}))
      };
    };

    // 1. Customer signup & per-account lockout after 5 wrong passwords from rotating IPs
    const customerSignup = await apiCall('/auth/signup', {
      method: 'POST',
      ip: '198.51.100.200',
      body: {
        name: 'Lockout Test Customer',
        email: 'lockout-customer@vyora.invalid',
        phone: '9876501122',
        password: 'CustomerSecret#2026'
      }
    });
    assert.equal(customerSignup.status, 201);
    const customerToken = customerSignup.payload.sessionToken;

    // Customer password change allows 8+ chars
    const customerPwdChange = await apiCall('/auth/password', {
      method: 'POST',
      token: customerToken,
      ip: '198.51.100.201',
      body: { currentPassword: 'CustomerSecret#2026', newPassword: 'Short8!x' }
    });
    assert.equal(customerPwdChange.status, 200);

    for (let i = 1; i <= 5; i += 1) {
      const failAttempt = await apiCall('/auth/login', {
        method: 'POST',
        ip: `198.51.100.${210 + i}`,
        body: { identity: 'lockout-customer@vyora.invalid', password: 'WrongPassword!' }
      });
      assert.equal(failAttempt.status, 401);
    }

    const lockedAttempt = await apiCall('/auth/login', {
      method: 'POST',
      ip: '198.51.100.220',
      body: { identity: 'lockout-customer@vyora.invalid', password: 'Short8!x' }
    });
    assert.equal(lockedAttempt.status, 429);
    assert.ok(Number(lockedAttempt.headers.get('retry-after')) >= 60);

    // Duplicate phone conflict on profile update returns 409 cleanly
    const secondCustomer = await apiCall('/auth/signup', {
      method: 'POST',
      ip: '198.51.100.221',
      body: { name: 'Second Customer', email: 'second-cust@vyora.invalid', phone: '9876501133', password: 'CustomerSecret#2026' }
    });
    assert.equal(secondCustomer.status, 201);
    const duplicatePhoneUpdate = await apiCall('/auth/profile', {
      method: 'PATCH',
      token: secondCustomer.payload.sessionToken,
      body: { phone: '9876501122' }
    });
    assert.equal(duplicatePhoneUpdate.status, 409);

    // 2. Strict Admin vs Customer separation on login portals and shopping/checkout/returns routes
    const adminBlockedOnCustomerLogin = await apiCall('/auth/login', {
      method: 'POST',
      ip: '198.51.100.222',
      body: { identity: 'demo.admin@vyora.local', password: process.env.VYORA_QA_ADMIN_PASSWORD || 'VyoraDemo@2026' }
    });
    assert.equal(adminBlockedOnCustomerLogin.status, 403);

    const adminLogin = await apiCall('/auth/admin/login', {
      method: 'POST',
      ip: '198.51.100.222',
      body: { identity: 'demo.admin@vyora.local', password: process.env.VYORA_QA_ADMIN_PASSWORD || 'VyoraDemo@2026' }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.payload.sessionToken;

    const adminShoppingChecks = await Promise.all([
      apiCall('/cart', { token: adminToken }),
      apiCall('/cart/items', { method: 'POST', token: adminToken, body: { productId: 'vyo-fash-01', quantity: 1 } }),
      apiCall('/wishlist', { token: adminToken }),
      apiCall('/wishlist', { method: 'PUT', token: adminToken, body: { productIds: ['vyo-fash-01'] } }),
      apiCall('/orders/cancellation-requests', { token: adminToken }),
      apiCall('/returns', { token: adminToken }),
      apiCall('/orders', {
        method: 'POST',
        token: adminToken,
        body: { idempotencyKey: 'admin-order-block-check', paymentMethod: 'COD', deliverySpeed: 'standard' }
      })
    ]);
    for (const check of adminShoppingChecks) {
      assert.equal(check.status, 403);
    }

    // 3. Server-side audit log filtering by result, search, and date works cleanly
    const auditFiltered = await apiCall('/admin/audit-logs?result=success&search=login', { token: adminToken });
    assert.equal(auditFiltered.status, 200);
    assert.ok(Array.isArray(auditFiltered.payload.logs));
    assert.ok(auditFiltered.payload.logs.length >= 1);
    assert.ok(auditFiltered.payload.logs.every((entry) => entry.result === 'success'));
  } finally {
    await server.stop();
  }
});

const createTestTlsCert = () => {
  const dir = join(tmpdir(), `vyora-smtp-cert-${process.pid}-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  const keyPath = join(dir, 'key.pem');
  const certPath = join(dir, 'cert.pem');
  const confPath = join(dir, 'openssl.cnf');
  writeFileSync(
    confPath,
    [
      '[req]',
      'default_bits = 2048',
      'prompt = no',
      'default_md = sha256',
      'x509_extensions = v3_req',
      'distinguished_name = dn',
      '[dn]',
      'CN = 127.0.0.1',
      '[v3_req]',
      'subjectAltName = @alt_names',
      '[alt_names]',
      'DNS.1 = localhost',
      'IP.1 = 127.0.0.1'
    ].join('\n')
  );
  const res = spawnSync('openssl', ['req', '-x509', '-nodes', '-days', '1', '-newkey', 'rsa:2048', '-keyout', keyPath, '-out', certPath, '-config', confPath], {
    encoding: 'utf8'
  });
  assert.equal(res.status, 0, `openssl failed: ${res.stderr}`);
  return {
    dir,
    key: readFileSync(keyPath, 'utf8'),
    cert: readFileSync(certPath, 'utf8'),
    certPath,
    cleanup: () => rmSync(dir, { recursive: true, force: true })
  };
};

const startMockSmtpServer = async ({ mode, key, cert, port = 0 }) => {
  const sessions = [];
  const handleSmtpSocket = (initialSocket, upgradedInitially) => {
    const session = { ehloDomains: [], mailFrom: [], rcptTo: [], messages: [], upgraded: upgradedInitially };
    sessions.push(session);
    let activeSocket = initialSocket;
    let buffer = '';
    let inData = false;
    let dataLines = [];
    let authStep = 0;

    const writeLine = (line) => {
      if (!activeSocket.destroyed) activeSocket.write(`${line}\r\n`);
    };

    const attach = (sock) => {
      activeSocket = sock;
      buffer = '';
      sock.on('data', onData);
      sock.on('error', () => {});
    };

    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      while (true) {
        const nlIdx = buffer.indexOf('\n');
        if (nlIdx === -1) break;
        const rawLine = buffer.slice(0, nlIdx).replace(/\r$/, '');
        buffer = buffer.slice(nlIdx + 1);

        if (inData) {
          if (rawLine === '.') {
            inData = false;
            session.messages.push(dataLines.join('\r\n'));
            dataLines = [];
            writeLine('250 2.0.0 OK queued');
          } else {
            dataLines.push(rawLine);
          }
          continue;
        }

        if (authStep > 0) {
          authStep += 1;
          if (authStep === 2) {
            writeLine('334 UGFzc3dvcmQ6');
          } else {
            authStep = 0;
            writeLine('235 2.7.0 Authentication successful');
          }
          continue;
        }

        const upper = rawLine.toUpperCase();
        if (upper.startsWith('EHLO ') || upper.startsWith('HELO ')) {
          session.ehloDomains.push(rawLine.slice(5).trim());
          if (!session.upgraded && mode === 'starttls') {
            writeLine('250-127.0.0.1 Hello');
            writeLine('250-STARTTLS');
            writeLine('250 AUTH PLAIN LOGIN');
          } else {
            writeLine('250-127.0.0.1 Hello');
            writeLine('250 AUTH PLAIN LOGIN');
          }
        } else if (upper === 'STARTTLS' && mode === 'starttls' && !session.upgraded) {
          writeLine('220 2.0.0 Ready to start TLS');
          activeSocket.off('data', onData);
          const tlsSock = new tls.TLSSocket(activeSocket, { isServer: true, key, cert });
          session.upgraded = true;
          attach(tlsSock);
        } else if (upper.startsWith('AUTH PLAIN')) {
          writeLine('235 2.7.0 Authentication successful');
        } else if (upper === 'AUTH LOGIN') {
          authStep = 1;
          writeLine('334 VXNlcm5hbWU6');
        } else if (upper.startsWith('MAIL FROM:')) {
          session.mailFrom.push(rawLine.slice('MAIL FROM:'.length).trim());
          writeLine('250 2.1.0 Ok');
        } else if (upper.startsWith('RCPT TO:')) {
          session.rcptTo.push(rawLine.slice('RCPT TO:'.length).trim());
          writeLine('250 2.1.5 Ok');
        } else if (upper === 'DATA') {
          inData = true;
          dataLines = [];
          writeLine('354 End data with <CR><LF>.<CR><LF>');
        } else if (upper === 'QUIT') {
          writeLine('221 2.0.0 Bye');
          activeSocket.end();
        } else {
          writeLine('502 Command not implemented');
        }
      }
    };

    attach(initialSocket);
    writeLine('220 127.0.0.1 ESMTP Test Server');
  };

  const server =
    mode === 'implicit_tls'
      ? createTlsServer({ key, cert }, (socket) => handleSmtpSocket(socket, true))
      : createNetServer((socket) => handleSmtpSocket(socket, false));

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(port, '127.0.0.1', resolveListen);
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    port: addr.port,
    sessions,
    close: () => new Promise((resolveClose) => server.close(() => resolveClose()))
  };
};

test('Phase 1A: Production OTP security protects real customers even with VYORA_DEMO_MODE=1 and hides OTP once SMTP is configured', async () => {
  const certBundle = createTestTlsCert();
  const smtpServer = await startMockSmtpServer({ mode: 'implicit_tls', key: certBundle.key, cert: certBundle.cert });
  const dbUnconfigured = join(tmpdir(), `vyora-p1a-otp-unconf-${process.pid}-${Date.now()}.sqlite`);
  const dbConfigured = join(tmpdir(), `vyora-p1a-otp-smtp-${process.pid}-${Date.now()}.sqlite`);

  const serverUnconfigured = await startServerProcess({
    dbPath: dbUnconfigured,
    env: {
      NODE_ENV: 'production',
      VYORA_TEST_MODE: '',
      VYORA_DEMO_MODE: '1',
      VYORA_AUTO_SEED_DEMO: '1',
      RAZORPAY_MODE: 'test',
      ADMIN_EMAIL: 'demo.admin@vyora.local',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
      SMTP_FROM: ''
    }
  });

  let serverConfigured;
  try {
    // Sign up real email customer and real phone-only customer in production + demo mode
    const emailSignup = await fetch(`${serverUnconfigured.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Real Email Patron', email: 'real-patron@example.in', password: 'StrongPassword#2026' })
    });
    assert.equal(emailSignup.status, 201);

    const phoneSignup = await fetch(`${serverUnconfigured.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Real Phone Patron', phone: '9822001122', password: 'StrongPassword#2026' })
    });
    assert.equal(phoneSignup.status, 201);

    // 1. Real email customer fails closed 503 with NO simulatedVerificationCode
    const realForgot = await fetch(`${serverUnconfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'real-patron@example.in' })
    });
    assert.equal(realForgot.status, 503);
    const realForgotPayload = await realForgot.json();
    assert.equal(realForgotPayload.simulatedVerificationCode, undefined);

    // 2. Real phone-only customer also fails closed 503 with NO simulatedVerificationCode
    const phoneForgot = await fetch(`${serverUnconfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: '9822001122' })
    });
    assert.equal(phoneForgot.status, 503);
    const phoneForgotPayload = await phoneForgot.json();
    assert.equal(phoneForgotPayload.simulatedVerificationCode, undefined);

    // 3. Unknown identity fails closed 503 (no enumeration oracle and no OTP)
    const unknownForgot = await fetch(`${serverUnconfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'never-existed@example.in' })
    });
    assert.equal(unknownForgot.status, 503);
    assert.equal((await unknownForgot.json()).simulatedVerificationCode, undefined);

    // 4. Positively identified seeded demo account retains simulated OTP when SMTP is unconfigured
    const demoForgot = await fetch(`${serverUnconfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'swapnali.patil@example.in' })
    });
    assert.equal(demoForgot.status, 200);
    const demoForgotPayload = await demoForgot.json();
    assert.match(String(demoForgotPayload.simulatedVerificationCode || ''), /^\d{6}$/);

    await serverUnconfigured.stop();

    // 5. Once SMTP is configured, simulatedVerificationCode is NEVER exposed for ANY account (even seeded demo)
    // and deliverable email stays required for real customers regardless of VYORA_DEMO_MODE=1.
    serverConfigured = await startServerProcess({
      dbPath: dbConfigured,
      env: {
        NODE_ENV: 'production',
        NODE_EXTRA_CA_CERTS: certBundle.certPath,
        VYORA_TEST_MODE: '',
        VYORA_DEMO_MODE: '1',
        VYORA_AUTO_SEED_DEMO: '1',
        RAZORPAY_MODE: 'test',
        ADMIN_EMAIL: 'demo.admin@vyora.local',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtpServer.port),
        SMTP_SECURE: 'true',
        SMTP_USER: 'smtp-user',
        SMTP_PASSWORD: 'smtp-password',
        SMTP_FROM: 'VYORA Concierge <concierge@vyora-mail.example>'
      }
    });

    const realSignup2 = await fetch(`${serverConfigured.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Real SMTP Patron', email: 'real-smtp-patron@example.in', password: 'StrongPassword#2026' })
    });
    assert.equal(realSignup2.status, 201);

    const phoneSignup2 = await fetch(`${serverConfigured.baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Phone Only Patron', phone: '9822003344', password: 'StrongPassword#2026' })
    });
    assert.equal(phoneSignup2.status, 201);

    const demoForgotWithSmtp = await fetch(`${serverConfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'swapnali.patil@example.in' })
    });
    assert.equal(demoForgotWithSmtp.status, 200);
    const demoWithSmtpPayload = await demoForgotWithSmtp.json();
    assert.equal(demoWithSmtpPayload.simulatedVerificationCode, undefined);

    const realForgotWithSmtp = await fetch(`${serverConfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'real-smtp-patron@example.in' })
    });
    assert.equal(realForgotWithSmtp.status, 200);
    assert.equal((await realForgotWithSmtp.json()).simulatedVerificationCode, undefined);

    const phoneForgotWithSmtp = await fetch(`${serverConfigured.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: '9822003344' })
    });
    assert.equal(phoneForgotWithSmtp.status, 200);
    assert.equal((await phoneForgotWithSmtp.json()).simulatedVerificationCode, undefined);

    // Verify SMTP sessions delivered swapnali + real-smtp-patron, and never delivered to @phone.vyora.invalid
    const sentRcpts = smtpServer.sessions.flatMap((s) => s.rcptTo);
    assert.ok(sentRcpts.includes('<swapnali.patil@example.in>'));
    assert.ok(sentRcpts.includes('<real-smtp-patron@example.in>'));
    assert.ok(!sentRcpts.some((r) => r.includes('phone.vyora.invalid')));
  } finally {
    await serverUnconfigured.stop().catch(() => {});
    if (serverConfigured) await serverConfigured.stop().catch(() => {});
    await smtpServer.close();
    certBundle.cleanup();
  }
});

test('Phase 1A: SMTP transport enforces TLS/STARTTLS modes, SMTP_FROM formatting & HELO/Message-ID domain, rejects insecure configs, and times out stalled handshakes', async () => {
  const certBundle = createTestTlsCert();
  const implicitTlsServer = await startMockSmtpServer({ mode: 'implicit_tls', key: certBundle.key, cert: certBundle.cert });
  let starttlsServer;
  let starttlsPort = 2525;
  try {
    starttlsServer = await startMockSmtpServer({ mode: 'starttls', key: certBundle.key, cert: certBundle.cert, port: 2525 });
  } catch {
    starttlsServer = await startMockSmtpServer({ mode: 'starttls', key: certBundle.key, cert: certBundle.cert, port: 0 });
    starttlsPort = starttlsServer.port;
  }
  // Blackholed TLS server: accepts TCP connection but never sends TLS handshake bytes
  const stalledSockets = new Set();
  const stalledServer = createNetServer((socket) => {
    stalledSockets.add(socket);
    socket.on('close', () => stalledSockets.delete(socket));
    socket.on('error', () => {});
  });
  await new Promise((resolveListen) => stalledServer.listen(0, '127.0.0.1', resolveListen));
  const stalledPort = stalledServer.address().port;

  const adminPassword = 'SmtpTestAdminSecret#2026!';
  const servers = [];
  const runAdminServer = async (extraEnv) => {
    const dbPath = join(tmpdir(), `vyora-p1a-smtp-${process.pid}-${Date.now()}-${servers.length}.sqlite`);
    const srv = await startServerProcess({
      dbPath,
      env: {
        NODE_ENV: 'production',
        NODE_EXTRA_CA_CERTS: certBundle.certPath,
        VYORA_TEST_MODE: '',
        VYORA_DEMO_MODE: '1',
        VYORA_AUTO_SEED_DEMO: '1',
        RAZORPAY_MODE: 'test',
        ADMIN_EMAIL: 'demo.admin@vyora.local',
        ADMIN_PASSWORD: adminPassword,
        SMTP_HOST: '127.0.0.1',
        SMTP_USER: 'vyora-mailer',
        SMTP_PASSWORD: 'vyora-secret-password',
        ...extraEnv
      }
    });
    servers.push(srv);
    const loginRes = await fetch(`${srv.baseUrl}/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: 'demo.admin@vyora.local', password: adminPassword })
    });
    assert.equal(loginRes.status, 200);
    const { sessionToken } = await loginRes.json();
    return { srv, token: sessionToken };
  };

  try {
    // 1. Implicit TLS + display-name SMTP_FROM -> verify & send, check EHLO, MAIL FROM, From, Message-ID domain
    const tlsCtx = await runAdminServer({
      SMTP_PORT: String(implicitTlsServer.port),
      SMTP_SECURE: 'true',
      SMTP_FROM: 'VYORA Concierge <concierge@mailer.vyora.example>'
    });
    const tlsVerify = await fetch(`${tlsCtx.srv.baseUrl}/admin/notification-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tlsCtx.token}` },
      body: JSON.stringify({ channel: 'email', mode: 'verify' })
    });
    assert.equal(tlsVerify.status, 200);
    assert.match((await tlsVerify.json()).message, /implicit TLS/i);

    const tlsSend = await fetch(`${tlsCtx.srv.baseUrl}/admin/notification-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tlsCtx.token}` },
      body: JSON.stringify({ channel: 'email', mode: 'send', recipient: 'patron@example.in' })
    });
    assert.equal(tlsSend.status, 200);
    const sentSession = implicitTlsServer.sessions.find((s) => s.messages.length > 0);
    assert.ok(sentSession);
    assert.ok(sentSession.ehloDomains.includes('mailer.vyora.example'));
    assert.deepEqual(sentSession.mailFrom, ['<concierge@mailer.vyora.example>']);
    const mime = sentSession.messages[0];
    assert.match(mime, /^From: "VYORA Concierge" <concierge@mailer\.vyora\.example>$/m);
    assert.match(mime, /^Message-ID: <[^<>@]+@mailer\.vyora\.example>$/m);

    // 2. Mandatory STARTTLS on 2525 (or starttls mode) even when SMTP_SECURE=true
    const starttlsCtx = await runAdminServer({
      SMTP_PORT: String(starttlsPort),
      SMTP_SECURE: starttlsPort === 2525 ? 'true' : 'starttls',
      SMTP_FROM: 'concierge@starttls.vyora.example'
    });
    const starttlsVerify = await fetch(`${starttlsCtx.srv.baseUrl}/admin/notification-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${starttlsCtx.token}` },
      body: JSON.stringify({ channel: 'email', mode: 'verify' })
    });
    assert.equal(starttlsVerify.status, 200);
    assert.match((await starttlsVerify.json()).message, /STARTTLS/i);

    // 3. Port 587 with SMTP_SECURE=true must choose TCP+STARTTLS (never implicit TLS!)
    const port587Ctx = await runAdminServer({
      SMTP_PORT: '587',
      SMTP_SECURE: 'true',
      SMTP_FROM: 'concierge@port587.vyora.example'
    });
    const port587Settings = await fetch(`${port587Ctx.srv.baseUrl}/admin/notification-settings`, {
      headers: { Authorization: `Bearer ${port587Ctx.token}` }
    }).then((r) => r.json());
    assert.equal(port587Settings.providers.emailConfigured, true);
    assert.equal(port587Settings.providers.smtpSecure, true);
    const port587Verify = await fetch(`${port587Ctx.srv.baseUrl}/admin/notification-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${port587Ctx.token}` },
      body: JSON.stringify({ channel: 'email', mode: 'verify' })
    });
    const port587VerifyPayload = await port587Verify.json();
    assert.equal(port587VerifyPayload.configured, true);
    assert.doesNotMatch(String(port587VerifyPayload.error || ''), /SMTP TLS connection failed/i);

    // 4. Reject unsupported / unencrypted SMTP configurations (port 25 and unencrypted custom port)
    const port25Ctx = await runAdminServer({
      SMTP_PORT: '25',
      SMTP_SECURE: 'false',
      SMTP_FROM: 'concierge@vyora.example'
    });
    const port25Settings = await fetch(`${port25Ctx.srv.baseUrl}/admin/notification-settings`, {
      headers: { Authorization: `Bearer ${port25Ctx.token}` }
    }).then((r) => r.json());
    assert.equal(port25Settings.providers.emailConfigured, false);
    assert.equal(port25Settings.providers.smtpSecure, false);
    assert.equal(
      (await fetch(`${port25Ctx.srv.baseUrl}/admin/notification-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${port25Ctx.token}` },
        body: JSON.stringify({ channel: 'email', mode: 'verify' })
      })).status,
      503
    );

    const unencryptedCustomCtx = await runAdminServer({
      SMTP_PORT: '2526',
      SMTP_SECURE: 'false',
      SMTP_FROM: 'concierge@vyora.example'
    });
    const customSettings = await fetch(`${unencryptedCustomCtx.srv.baseUrl}/admin/notification-settings`, {
      headers: { Authorization: `Bearer ${unencryptedCustomCtx.token}` }
    }).then((r) => r.json());
    assert.equal(customSettings.providers.emailConfigured, false);
    assert.equal(customSettings.providers.smtpSecure, false);

    // 5. Reject header-injected SMTP_FROM
    const injectedFromCtx = await runAdminServer({
      SMTP_PORT: String(implicitTlsServer.port),
      SMTP_SECURE: 'true',
      SMTP_FROM: 'Evil\r\nBcc: pwn@evil.test <concierge@vyora.example>'
    });
    const injectedSettings = await fetch(`${injectedFromCtx.srv.baseUrl}/admin/notification-settings`, {
      headers: { Authorization: `Bearer ${injectedFromCtx.token}` }
    }).then((r) => r.json());
    assert.equal(injectedSettings.providers.emailConfigured, false);

    // 6. Bounded connection timeout on stalled TLS handshake
    const timeoutCtx = await runAdminServer({
      SMTP_PORT: String(stalledPort),
      SMTP_SECURE: 'true',
      SMTP_CONNECT_TIMEOUT_MS: '500',
      SMTP_FROM: 'concierge@timeout.vyora.example'
    });
    const startedAt = Date.now();
    const timeoutVerify = await fetch(`${timeoutCtx.srv.baseUrl}/admin/notification-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${timeoutCtx.token}` },
      body: JSON.stringify({ channel: 'email', mode: 'verify' })
    });
    const elapsedMs = Date.now() - startedAt;
    assert.equal(timeoutVerify.status, 502);
    assert.ok(elapsedMs < 4000, `Expected bounded SMTP timeout <4000ms, got ${elapsedMs}ms`);
    assert.match((await timeoutVerify.json()).error, /timed out/i);
  } finally {
    await Promise.all(servers.map((srv) => srv.stop().catch(() => {})));
    await implicitTlsServer.close();
    await starttlsServer.close();
    for (const sock of stalledSockets) sock.destroy();
    stalledServer.closeAllConnections?.();
    await new Promise((resolveClose) => stalledServer.close(() => resolveClose()));
    certBundle.cleanup();
  }
});

test('Password reset OTP lockout: 5-attempt cap, restart persistence, independent tokens, expiry/consumption/enumeration protections', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `otp-lockout-${process.pid}-${Date.now()}.sqlite`);
  const env = {
    NODE_ENV: 'test',
    VYORA_TEST_MODE: '1',
    RAZORPAY_MODE: 'test',
    VYORA_TEST_EMAIL_CAPTURE_URL: '',
    SMTP_HOST: '',
    SMTP_PORT: '',
    SMTP_USER: '',
    SMTP_PASSWORD: '',
    SMTP_FROM: '',
    ADMIN_EMAIL: 'otp-lock-admin@vyora.invalid'
  };

  let server = await startServerProcess({ dbPath, env });
  const jsonPost = async (baseUrl, path, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, payload: await res.json() };
  };
  const readLatestToken = (email) => {
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA busy_timeout = 3000');
    const row = db.prepare(`
      SELECT t.id, t.failed_attempts, t.locked_at, t.used_at, t.expires_at
      FROM password_reset_tokens t
      JOIN users u ON u.id = t.user_id
      WHERE LOWER(u.email) = LOWER(?)
      ORDER BY t.created_at DESC
      LIMIT 1
    `).get(email);
    db.close();
    return row;
  };

  try {
    // Verify SQLite schema columns exist
    {
      const db = new DatabaseSync(dbPath);
      const cols = new Set(db.prepare('PRAGMA table_info("password_reset_tokens")').all().map((c) => c.name));
      db.close();
      assert.equal(cols.has('failed_attempts'), true);
      assert.equal(cols.has('locked_at'), true);
    }

    const emailA = 'otp-patron-a@example.in';
    const emailB = 'otp-patron-b@example.in';
    assert.equal((await jsonPost(server.baseUrl, '/auth/signup', { name: 'Patron A', email: emailA, password: 'InitialPassword#1' })).status, 201);
    assert.equal((await jsonPost(server.baseUrl, '/auth/signup', { name: 'Patron B', email: emailB, password: 'InitialPassword#2' })).status, 201);

    // 4. Correct OTP works before the lockout threshold (even after 4 failed attempts)
    const forgotA = await jsonPost(server.baseUrl, '/auth/forgot-password', { identity: emailA });
    assert.equal(forgotA.status, 200);
    const codeA1 = String(forgotA.payload.simulatedVerificationCode);
    assert.match(codeA1, /^\d{6}$/);

    const wrongFor = (validCode, offset) => {
      const candidate = String((Number(validCode) + offset) % 1_000_000).padStart(6, '0');
      return candidate === validCode ? '000000' : candidate;
    };

    for (let i = 1; i <= 4; i += 1) {
      const res = await jsonPost(server.baseUrl, '/auth/reset-password', {
        identity: emailA,
        code: wrongFor(codeA1, i),
        newPassword: 'UpdatedPassword#1'
      });
      assert.equal(res.status, 400);
      assert.equal(res.payload.error, 'Invalid or expired password reset verification code');
      const tok = readLatestToken(emailA);
      assert.equal(tok.failed_attempts, i);
      assert.equal(tok.locked_at, null);
      assert.equal(tok.used_at, null);
    }

    const validBeforeLock = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: emailA,
      code: codeA1,
      newPassword: 'UpdatedPassword#1'
    });
    assert.equal(validBeforeLock.status, 200);
    assert.equal(validBeforeLock.payload.success, true);

    // 7. Consumed token cannot be reused
    const reuseA = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: emailA,
      code: codeA1,
      newPassword: 'ReusedPassword#1'
    });
    assert.equal(reuseA.status, 400);
    assert.equal(reuseA.payload.error, 'Invalid or expired password reset verification code');
    assert.equal((await jsonPost(server.baseUrl, '/auth/login', { identity: emailA, password: 'UpdatedPassword#1' })).status, 200);

    // 10. Separate tokens have independent counters & 8. Counter persists across server restart
    const forgotB = await jsonPost(server.baseUrl, '/auth/forgot-password', { identity: emailB });
    assert.equal(forgotB.status, 200);
    const codeB1 = String(forgotB.payload.simulatedVerificationCode);
    assert.match(codeB1, /^\d{6}$/);

    for (let i = 1; i <= 3; i += 1) {
      const failB = await jsonPost(server.baseUrl, '/auth/reset-password', {
        identity: emailB,
        code: wrongFor(codeB1, i),
        newPassword: 'AttemptBPassword#2'
      });
      assert.equal(failB.status, 400);
    }
    assert.equal(readLatestToken(emailB).failed_attempts, 3);

    await server.stop({ preserveDb: true });
    server = await startServerProcess({ dbPath, env });
    assert.equal(readLatestToken(emailB).failed_attempts, 3, 'failed_attempts must persist across server restart');

    // 4th invalid attempt does not prematurely lock
    const fourthB = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: emailB,
      code: wrongFor(codeB1, 4),
      newPassword: 'AttemptBPassword#2'
    });
    assert.equal(fourthB.status, 400);
    {
      const tok = readLatestToken(emailB);
      assert.equal(tok.failed_attempts, 4);
      assert.equal(tok.locked_at, null);
      assert.equal(tok.used_at, null);
    }

    // 2. Fifth invalid attempt locks and invalidates token
    const fifthB = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: emailB,
      code: wrongFor(codeB1, 5),
      newPassword: 'AttemptBPassword#2'
    });
    assert.equal(fifthB.status, 400);
    {
      const tok = readLatestToken(emailB);
      assert.equal(tok.failed_attempts, 5);
      assert.ok(tok.locked_at, 'locked_at must be set on 5th failed attempt');
      assert.ok(tok.used_at, 'used_at must be set when token locks on 5th failed attempt');
    }

    // 3. Sixth invalid attempt remains rejected and does not advance past 5
    const sixthB = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: emailB,
      code: wrongFor(codeB1, 6),
      newPassword: 'AttemptBPassword#2'
    });
    assert.equal(sixthB.status, 400);
    assert.equal(readLatestToken(emailB).failed_attempts, 5);

    // 5. Correct OTP cannot work after lockout
    const validAfterLockB = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: emailB,
      code: codeB1,
      newPassword: 'AttemptBPassword#2'
    });
    assert.equal(validAfterLockB.status, 400);
    assert.equal(validAfterLockB.payload.error, 'Invalid or expired password reset verification code');

    // Requesting a fresh reset issues a new independent token with failed_attempts=0
    const forgotB2 = await jsonPost(server.baseUrl, '/auth/forgot-password', { identity: emailB });
    assert.equal(forgotB2.status, 200);
    const codeB2 = String(forgotB2.payload.simulatedVerificationCode);
    assert.equal(readLatestToken(emailB).failed_attempts, 0);
    assert.equal((await jsonPost(server.baseUrl, '/auth/reset-password', { identity: emailB, code: codeB2, newPassword: 'FreshBPassword#2' })).status, 200);

    // 6. Expired token remains rejected and cannot be revived
    const forgotExp = await jsonPost(server.baseUrl, '/auth/forgot-password', { identity: emailA });
    const codeExp = String(forgotExp.payload.simulatedVerificationCode);
    {
      const tok = readLatestToken(emailA);
      const db = new DatabaseSync(dbPath);
      db.prepare('UPDATE password_reset_tokens SET expires_at = ? WHERE id = ?').run(Date.now() - 10_000, tok.id);
      db.close();
    }
    const expWrong = await jsonPost(server.baseUrl, '/auth/reset-password', { identity: emailA, code: wrongFor(codeExp, 1), newPassword: 'ExpPassword#1' });
    const expValid = await jsonPost(server.baseUrl, '/auth/reset-password', { identity: emailA, code: codeExp, newPassword: 'ExpPassword#1' });
    assert.equal(expWrong.status, 400);
    assert.equal(expValid.status, 400);
    assert.equal(expValid.payload.error, 'Invalid or expired password reset verification code');

    // 11. Account-enumeration protections remain intact across forgot-password and reset-password
    const unknownForgot = await jsonPost(server.baseUrl, '/auth/forgot-password', { identity: 'nonexistent-patron@example.in' });
    assert.equal(unknownForgot.status, 200);
    assert.equal(unknownForgot.payload.simulatedVerificationCode, undefined);
    const unknownReset = await jsonPost(server.baseUrl, '/auth/reset-password', {
      identity: 'nonexistent-patron@example.in',
      code: '123456',
      newPassword: 'SomePassword#99'
    });
    assert.equal(unknownReset.status, 400);
    assert.equal(unknownReset.payload.error, 'Invalid or expired password reset verification code');
  } finally {
    await server.stop().catch(() => {});
    cleanupSqliteFiles(dbPath);
  }
});

test('Password reset OTP lockout: concurrent invalid requests respect 5-attempt limit and IP authRateLimit still enforces 429', async () => {
  const dbPath = join(projectRoot, 'data', 'isolated-test', `otp-concurrency-ratelimit-${process.pid}-${Date.now()}.sqlite`);
  const server = await startServerProcess({
    dbPath,
    env: {
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test',
      VYORA_TEST_EMAIL_CAPTURE_URL: '',
      SMTP_HOST: '',
      SMTP_PORT: '',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
      SMTP_FROM: '',
      ADMIN_EMAIL: 'otp-conc-admin@vyora.invalid'
    }
  });

  const jsonPost = async (path, body) => {
    const res = await fetch(`${server.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, headers: res.headers, payload: await res.json() };
  };

  try {
    const email = 'otp-concurrent@example.in';
    assert.equal((await jsonPost('/auth/signup', { name: 'Concurrent Patron', email, password: 'InitialPassword#9' })).status, 201);
    const forgot = await jsonPost('/auth/forgot-password', { identity: email });
    assert.equal(forgot.status, 200);
    const validCode = String(forgot.payload.simulatedVerificationCode);
    assert.match(validCode, /^\d{6}$/);

    // 9. Fire 10 concurrent invalid reset attempts simultaneously (requests 3..12 of 20 allowed by IP limiter)
    const concurrentInvalid = await Promise.all(
      Array.from({ length: 10 }, (_, idx) => {
        const wrong = String((Number(validCode) + idx + 1) % 1_000_000).padStart(6, '0');
        return jsonPost('/auth/reset-password', {
          identity: email,
          code: wrong === validCode ? '000000' : wrong,
          newPassword: 'ConcurrentNewPassword#9'
        });
      })
    );
    for (const attempt of concurrentInvalid) {
      assert.equal(attempt.status, 400);
      assert.equal(attempt.payload.error, 'Invalid or expired password reset verification code');
    }

    {
      const db = new DatabaseSync(dbPath);
      const tok = db.prepare(`
        SELECT t.failed_attempts, t.locked_at, t.used_at
        FROM password_reset_tokens t
        JOIN users u ON u.id = t.user_id
        WHERE LOWER(u.email) = LOWER(?)
        ORDER BY t.created_at DESC
        LIMIT 1
      `).get(email);
      db.close();
      assert.equal(tok.failed_attempts, 5, 'concurrent invalid attempts must cap failed_attempts cleanly at 5');
      assert.ok(tok.locked_at);
      assert.ok(tok.used_at);
    }

    // Valid OTP is rejected after concurrent lockout (request 13)
    const validAfterConc = await jsonPost('/auth/reset-password', {
      identity: email,
      code: validCode,
      newPassword: 'ConcurrentNewPassword#9'
    });
    assert.equal(validAfterConc.status, 400);

    // 12. Existing IP-based authRateLimit (20 req / 15 min) still enforces 429 on 21st request
    for (let reqNum = 14; reqNum <= 20; reqNum += 1) {
      const filler = await jsonPost('/auth/reset-password', {
        identity: email,
        code: '111111',
        newPassword: 'ConcurrentNewPassword#9'
      });
      assert.equal(filler.status, 400, `Request #${reqNum} should reach handler before 20-request cap`);
    }
    const throttled = await jsonPost('/auth/reset-password', {
      identity: email,
      code: '111111',
      newPassword: 'ConcurrentNewPassword#9'
    });
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get('retry-after')) >= 1);
  } finally {
    await server.stop().catch(() => {});
    cleanupSqliteFiles(dbPath);
  }
});






