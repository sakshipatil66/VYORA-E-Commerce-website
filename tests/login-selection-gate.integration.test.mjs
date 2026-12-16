import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const loadPlaywright = async () => {
  for (const candidate of [
    'playwright',
    '/usr/local/share/bun-global/node_modules/playwright/index.mjs'
  ]) {
    try {
      return await import(candidate);
    } catch {
      // try next candidate
    }
  }
  throw new Error('Playwright is required to run login selection tests.');
};

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const startIsolatedServer = async () => {
  const dbPath = join(
    tmpdir(),
    `vyora-login-gate-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
  const port = 39000 + Math.floor(Math.random() * 10000);
  const qaPreload = join(tmpdir(), `tsx-qa-login-gate-${process.pid}-${port}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  let output = '';
  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
      NODE_ENV: 'development',
      VYORA_TEST_MODE: '0',
      RAZORPAY_MODE: 'test',
      ADMIN_EMAIL: '',
      ADMIN_SETUP_TOKEN: '',
      DATABASE_PATH: dbPath,
      PORT: String(port),
      API_PORT: String(port)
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
    } catch {
      // wait for server startup
    }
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

const apiCall = async (baseUrl, path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
};

const VIEWPORTS = [
  { name: 'Desktop 1440', width: 1440, height: 900 },
  { name: 'Tablet 768', width: 768, height: 1024 },
  { name: 'Mobile 375', width: 375, height: 812 },
  { name: 'Mobile 320', width: 320, height: 568 }
];

const assertNoOverflow = async (page, label) => {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));
  assert.ok(
    dims.scrollWidth <= dims.innerWidth,
    `${label}: horizontal overflow ${dims.scrollWidth} > ${dims.innerWidth}`
  );
};

test('Login Selection Page first screen, Customer & Admin login redirects, protected route blocking, logout return, and Desktop/Tablet/Mobile layout', async () => {
  const { chromium } = await loadPlaywright();
  const server = await startIsolatedServer();
  const browser = await chromium.launch({ headless: true });

  const adminEmail = 'gate.admin@vyora.invalid';
  const adminPassword = 'VyoraGateAdmin#2026';
  const custEmail = 'gate.customer@vyora.invalid';
  const custPassword = 'VyoraGateCust#2026';

  try {
    // Seed an existing Super Admin and an existing Customer without altering storefront logic
    const setupRes = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: { name: 'Gate Super Admin', email: adminEmail, password: adminPassword }
    });
    assert.equal(setupRes.status, 201);

    const custRes = await apiCall(server.baseUrl, '/auth/signup', {
      method: 'POST',
      body: { name: 'Gate Patron', email: custEmail, phone: '9876543211', password: custPassword }
    });
    assert.equal(custRes.status, 201);

    // Protected backend endpoints must reject unauthenticated callers
    for (const protectedApi of ['/cart', '/wishlist', '/orders', '/returns', '/admin/overview', '/admin/products']) {
      const res = await apiCall(server.baseUrl, protectedApi);
      assert.equal(res.status, 401, `${protectedApi} must return 401 when unauthenticated`);
    }

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    const server5xx = [];
    page.on('pageerror', (err) => {
      if (!String(err.message || '').includes('WebSocket')) {
        pageErrors.push(err.message);
      }
    });
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 500) {
        server5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Opening website URL `/` shows Login Selection Page first — NOT homepage
    await page.goto(`${server.origin}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(await page.locator('button[data-testid="select-customer-login"]').isVisible(), true);
    assert.equal(await page.locator('a[data-testid="select-admin-login"]').isVisible(), true);
    assert.equal(await page.locator('section[aria-roledescription="carousel"]').count(), 0, 'Homepage hero must NOT render before login');
    assert.equal(await page.locator('.vyora-admin-shell').count(), 0, 'AdminDashboard must NOT render before login');

    // 2. Unauthenticated users cannot access protected customer or storefront routes directly
    for (const protectedPath of ['/checkout', '/my-orders', '/wishlist', '/profile', '/shop']) {
      await page.goto(`${server.origin}${protectedPath}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('h1#login-selection-title', { timeout: 6000 });
      assert.equal(await page.locator('button[data-testid="select-customer-login"]').isVisible(), true);
      assert.equal(await page.locator('header nav[aria-label="Marketplace categories"]').count(), 0, `${protectedPath} must not expose storefront header when unauthenticated`);
    }

    // 3. Responsive layout check across Desktop, Tablet, and Mobile on Login Selection Page + Customer Login view
    await page.goto(`${server.origin}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button[data-testid="select-customer-login"]', { timeout: 6000 });
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      await assertNoOverflow(page, `LoginSelectionPage ${vp.name}`);
      assert.equal(await page.locator('button[data-testid="select-customer-login"]').isVisible(), true);
      assert.equal(await page.locator('a[data-testid="select-admin-login"]').isVisible(), true);
    }

    await page.locator('button[data-testid="select-customer-login"]').click();
    await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 6000 });
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      await assertNoOverflow(page, `CustomerAuthGate ${vp.name}`);
    }

    // Back button returns to Login Selection Page
    await page.locator('button[data-testid="back-to-login-selection"]').click();
    await page.waitForSelector('h1#login-selection-title', { timeout: 5000 });

    // 4. Customer Login authenticates customer and redirects to homepage (`/`)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('button[data-testid="select-customer-login"]').click();
    await page.fill('#customer-auth-identity-signin', custEmail);
    await page.fill('#customer-auth-password-signin', custPassword);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200),
      page.click('button[data-testid="customer-auth-submit-signin"]')
    ]);
    await page.waitForSelector('section[aria-roledescription="carousel"]', { timeout: 10000 });
    await page.waitForSelector('header button[aria-label="My account profile"]', { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, '/');
    assert.ok((await page.locator('article h3').count()) > 0, 'Authenticated customer homepage must display products');

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      await assertNoOverflow(page, `Authenticated Homepage ${vp.name}`);
    }

    // Customer logout returns to Login Selection Page
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('header button[aria-label="My account profile"]').click();
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, '/');
    assert.equal(await page.locator('section[aria-roledescription="carousel"]').count(), 0);

    // 5. Admin Login option opens /admin/login, checks responsive layouts, authenticates admin -> redirects to /admin
    await page.locator('a[data-testid="select-admin-login"]').click();
    await page.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 6000 });
    assert.equal(new URL(page.url()).pathname, '/admin/login');
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      await assertNoOverflow(page, `AdminLoginPage ${vp.name}`);
    }

    // Back from AdminLoginPage returns to Login Selection Page
    await page.locator('button[data-testid="admin-back-to-login-selection"]').click();
    await page.waitForSelector('h1#login-selection-title', { timeout: 5000 });
    assert.equal(new URL(page.url()).pathname, '/');

    // Re-enter Admin Login and sign in as Super Admin -> Admin Dashboard
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('a[data-testid="select-admin-login"]').click();
    await page.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 6000 });
    await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', adminEmail);
    await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', adminPassword);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/admin/login') && res.status() === 200),
      page.click('button[data-testid="admin-auth-submit-admin_signin"]')
    ]);
    await page.waitForSelector('.vyora-admin-shell .admin-sidebar nav button', { timeout: 10000 });
    assert.equal(new URL(page.url()).pathname, '/admin');

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      await assertNoOverflow(page, `AdminDashboard ${vp.name}`);
    }

    // 6. Admin logout returns to Login Selection Page at `/`
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.vyora-admin-shell button[aria-label="Sign out"]').click();
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, '/');
    assert.equal(await page.locator('.vyora-admin-shell').count(), 0);

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(server5xx, [], `Unexpected 5xx responses: ${server5xx.join('; ')}`);

    await ctx.close();
  } finally {
    await browser.close();
    await server.stop();
  }
});
