import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
  const port = 34000 + Math.floor(Math.random() * 18000);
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




