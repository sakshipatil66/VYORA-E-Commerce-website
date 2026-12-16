import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  throw new Error('Playwright is required to run admin authentication UI tests.');
};

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const startNonTestServer = async (extraEnv = {}) => {
  const dbPath = join(tmpdir(), `vyora-auth-setup-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`);
  const port = 37000 + Math.floor(Math.random() * 14000);
  const qaPreload = join(tmpdir(), `tsx-qa-auth-${process.pid}-${port}.cjs`);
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
      API_PORT: String(port),
      ...extraEnv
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
      // waiting for server startup
    }
    await delay(200);
  }
  assert.ok(ready, `Isolated non-test server failed to start on ${origin}.\n${output}`);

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

  return { origin, baseUrl: `${origin}/api`, dbPath, stop };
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
  return { status: response.status, payload, headers: response.headers };
};

test('First-run Super Admin setup, login, wrong password rejection, RBAC, and logout in non-test DB', async () => {
  const { chromium } = await loadPlaywright();
  const server = await startNonTestServer();
  const browser = await chromium.launch({ headless: true });

  const ownerEmail = 'owner.qa@vyora.invalid';
  const ownerPassword = 'VyoraOwner!Pass#2026';

  try {
    // 1. Fresh non-test DB starts with 0 users/admins and protects all admin routes
    for (const protectedPath of ['/admin/overview', '/admin/summary', '/admin/staff', '/admin/settings']) {
      const unauthRes = await apiCall(server.baseUrl, protectedPath);
      assert.equal(unauthRes.status, 401, `${protectedPath} must reject unauthenticated requests`);
    }

    const initialStatus = await apiCall(server.baseUrl, '/auth/admin-setup-status');
    assert.equal(initialStatus.status, 200);
    assert.deepEqual(initialStatus.payload, {
      setupRequired: true,
      setupTokenRequired: false,
      restrictedToConfiguredEmail: false
    });

    // Weak password is rejected
    const weakSetup = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: { name: 'Store Owner', email: ownerEmail, password: 'shortpass' }
    });
    assert.equal(weakSetup.status, 400);

    // 2. UI flow on /admin redirects to /admin/login, opens Initialize Super Admin, creates Super Admin, and opens /admin
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const unexpectedApiFailures = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 400 && !res.url().includes('/api/auth/me')) {
        unexpectedApiFailures.push(`${res.status()} ${new URL(res.url()).pathname}`);
      }
    });

    await page.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 6000 });
    await page.waitForSelector('h1#auth-title:has-text("Initialize Super Admin")', { timeout: 6000 });
    assert.equal(new URL(page.url()).pathname, '/admin/login');

    const pageErrors = [];
    const seenApiCalls = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().includes('/api/')) {
        seenApiCalls.push(`${res.request().method()} ${new URL(res.url()).pathname} -> ${res.status()}`);
      }
    });

    const portal = page.locator('section[aria-labelledby="auth-title"]');
    await portal.locator('input[autocomplete="name"]').fill('Vyora Store Owner');
    await portal.locator('input[type="email"]').fill(ownerEmail);
    await portal.locator('input[placeholder="At least 10 characters"]').fill(ownerPassword);
    await portal.locator('input[placeholder="Re-enter your Super Admin password"]').fill('MismatchPass1');
    await portal.locator('button[type="submit"]').click();
    await portal.locator('[role="alert"]').waitFor({ timeout: 4000 });
    assert.match(await portal.locator('[role="alert"]').textContent(), /do not match/i);

    await portal.locator('input[placeholder="Re-enter your Super Admin password"]').fill(ownerPassword);
    await portal.locator('button[type="submit"]').click();

    try {
      await page.waitForSelector('.vyora-admin-shell .admin-sidebar nav button', { timeout: 15000 });
    } catch (waitErr) {
      const url = page.url();
      const bodyText = await page.locator('body').innerText().catch(() => '');
      throw new Error(`Wait failed at ${url}. errors=${JSON.stringify(pageErrors)} seenApi=${JSON.stringify(seenApiCalls)} apiFailures=${JSON.stringify(unexpectedApiFailures)} body=${bodyText.slice(0, 600)}\nOriginal: ${waitErr.message}`);
    }
    assert.deepEqual(unexpectedApiFailures, []);
    assert.equal(new URL(page.url()).pathname, '/admin');

    const navLabels = await page.locator('.vyora-admin-shell .admin-sidebar nav button').allTextContents();
    assert.ok(navLabels.some((t) => t.includes('Overview')), 'Super Admin must see Overview');
    assert.ok(navLabels.some((t) => t.includes('Staff & permissions')), 'Super Admin must see Staff & permissions');
    assert.ok(navLabels.some((t) => t.includes('General settings')), 'Super Admin must see General settings');

    // Verify DB stores scrypt hash (never plaintext) and super_admin role
    const db = new DatabaseSync(server.dbPath);
    const createdRow = db
      .prepare('SELECT id, email, role, staff_role, password_hash FROM users WHERE email = ?')
      .get(ownerEmail);
    db.close();
    assert.ok(createdRow);
    assert.equal(createdRow.role, 'admin');
    assert.equal(createdRow.staff_role, 'super_admin');
    assert.match(createdRow.password_hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
    assert.equal(createdRow.password_hash.includes(ownerPassword), false);

    // 3. Setup endpoint is locked permanently once an admin exists
    const lockedStatus = await apiCall(server.baseUrl, '/auth/admin-setup-status');
    assert.equal(lockedStatus.status, 200);
    assert.equal(lockedStatus.payload.setupRequired, false);

    const secondSetup = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: { name: 'Attacker', email: 'attacker@vyora.invalid', password: 'AnotherLongPassword#2026' }
    });
    assert.equal(secondSetup.status, 409);

    // 4. Logout from AdminDashboard redirects back to /admin/login and invalidates session
    await page.locator('.vyora-admin-shell button[aria-label="Sign out"]').click();
    await page.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, '/admin/login');

    // Verify separate portal routes: Admin blocked on /auth/login (403), allowed on /auth/admin/login (200)
    const adminOnCustomerRoute = await apiCall(server.baseUrl, '/auth/login', {
      method: 'POST',
      body: { identity: ownerEmail, password: ownerPassword }
    });
    assert.equal(adminOnCustomerRoute.status, 403);

    const loginRes = await apiCall(server.baseUrl, '/auth/admin/login', {
      method: 'POST',
      body: { identity: ownerEmail, password: ownerPassword }
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.payload.user.staffRole, 'super_admin');
    const adminToken = loginRes.payload.sessionToken;
    assert.equal((await apiCall(server.baseUrl, '/admin/staff', { token: adminToken })).status, 200);
    assert.equal((await apiCall(server.baseUrl, '/admin/settings', { token: adminToken })).status, 200);

    const logoutRes = await apiCall(server.baseUrl, '/auth/logout', {
      method: 'POST',
      token: adminToken,
      body: {}
    });
    assert.equal(logoutRes.status, 200);
    assert.equal((await apiCall(server.baseUrl, '/auth/me', { token: adminToken })).status, 401);
    assert.equal((await apiCall(server.baseUrl, '/admin/staff', { token: adminToken })).status, 401);

    // Customer cannot log in via /auth/admin/login (403)
    const custSignup = await apiCall(server.baseUrl, '/auth/signup', {
      method: 'POST',
      body: { name: 'Portal Check Customer', email: 'portal.cust@vyora.invalid', password: 'CustomerPass#2026' }
    });
    assert.equal(custSignup.status, 201);
    const custOnAdminRoute = await apiCall(server.baseUrl, '/auth/admin/login', {
      method: 'POST',
      body: { identity: 'portal.cust@vyora.invalid', password: 'CustomerPass#2026' }
    });
    assert.equal(custOnAdminRoute.status, 403);

    // 5. Wrong password is rejected in UI and API; valid password on /admin/login opens /admin
    const badLogin = await apiCall(server.baseUrl, '/auth/admin/login', {
      method: 'POST',
      body: { identity: ownerEmail, password: 'WrongPassword#2026' }
    });
    assert.equal(badLogin.status, 401);

    const freshCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const loginPage = await freshCtx.newPage();
    await loginPage.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
    await loginPage.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 6000 });
    assert.equal(new URL(loginPage.url()).pathname, '/admin/login');
    assert.equal(await loginPage.locator('h1#auth-title:has-text("Initialize Super Admin")').count(), 0);
    assert.equal(await loginPage.locator('h1#auth-title:has-text("Administrator Sign In")').count(), 1);

    await loginPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', ownerEmail);
    await loginPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', 'WrongPassword#2026');
    await loginPage.click('section[aria-labelledby="auth-title"] button[type="submit"]');
    await loginPage.waitForSelector('section[aria-labelledby="auth-title"] [role="alert"]', { timeout: 5000 });
    assert.match(await loginPage.locator('section[aria-labelledby="auth-title"] [role="alert"]').textContent(), /incorrect/i);

    await loginPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', ownerPassword);
    await loginPage.click('section[aria-labelledby="auth-title"] button[type="submit"]');
    await loginPage.waitForSelector('.vyora-admin-shell .admin-sidebar nav button', { timeout: 8000 });
    assert.equal(new URL(loginPage.url()).pathname, '/admin');

    await freshCtx.close();
    await ctx.close();
  } finally {
    await browser.close();
    await server.stop();
  }
});

test('ADMIN_SETUP_TOKEN, ADMIN_EMAIL restriction, and password-verified existing account promotion preserve records', async () => {
  const configuredToken = 'setup-token-qa-9911';
  const configuredEmail = 'restricted.owner@vyora.invalid';
  const server = await startNonTestServer({
    ADMIN_SETUP_TOKEN: configuredToken,
    ADMIN_EMAIL: configuredEmail
  });

  try {
    const statusRes = await apiCall(server.baseUrl, '/auth/admin-setup-status');
    assert.equal(statusRes.status, 200);
    assert.deepEqual(statusRes.payload, {
      setupRequired: true,
      setupTokenRequired: true,
      restrictedToConfiguredEmail: true
    });

    // Public catalog read returns 200 while protected account/order/admin endpoints return 401
    assert.equal((await apiCall(server.baseUrl, '/products')).status, 200);
    assert.equal((await apiCall(server.baseUrl, '/auth/me')).status, 401);
    assert.equal((await apiCall(server.baseUrl, '/orders')).status, 401);
    assert.equal((await apiCall(server.baseUrl, '/admin/summary')).status, 401);

    // Create an existing customer record and check products count before promotion
    const existingPassword = 'CustomerExisting#2026';
    const customerSignup = await apiCall(server.baseUrl, '/auth/signup', {
      method: 'POST',
      body: {
        name: 'Existing Owner Customer',
        email: configuredEmail,
        phone: '9876543210',
        password: existingPassword
      }
    });
    assert.equal(customerSignup.status, 201);
    assert.equal(customerSignup.payload.user.role, 'customer');

    const productsBefore = await apiCall(server.baseUrl, '/products', { token: customerSignup.payload.sessionToken });
    assert.equal(productsBefore.status, 200);
    const productCountBefore = productsBefore.payload.length;

    // Missing or wrong setup token fails with 403
    const badToken = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: {
        name: 'Existing Owner Customer',
        email: configuredEmail,
        password: existingPassword,
        setupToken: 'wrong-token'
      }
    });
    assert.equal(badToken.status, 403);

    // Wrong email when ADMIN_EMAIL is set fails with 403
    const wrongEmail = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: {
        name: 'Other Admin',
        email: 'other@vyora.invalid',
        password: 'LongEnoughPassword#2026',
        setupToken: configuredToken
      }
    });
    assert.equal(wrongEmail.status, 403);

    // Promoting existing user with wrong password fails with 409 (prevents account takeover)
    const wrongExistingPass = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: {
        name: 'Existing Owner Customer',
        email: configuredEmail,
        password: 'NotTheirRealPassword#2026',
        setupToken: configuredToken
      }
    });
    assert.equal(wrongExistingPass.status, 409);

    // Valid token, matching ADMIN_EMAIL, and verified existing password promotes cleanly while preserving ID & products
    const promoted = await apiCall(server.baseUrl, '/auth/admin-setup', {
      method: 'POST',
      body: {
        name: 'Existing Owner Customer',
        email: configuredEmail,
        password: existingPassword,
        setupToken: configuredToken
      }
    });
    assert.equal(promoted.status, 201);
    assert.equal(promoted.payload.user.id, customerSignup.payload.user.id);
    assert.equal(promoted.payload.user.role, 'admin');
    assert.equal(promoted.payload.user.staffRole, 'super_admin');

    const productsAfter = await apiCall(server.baseUrl, '/products', { token: promoted.payload.sessionToken });
    assert.equal(productsAfter.status, 200);
    assert.equal(productsAfter.payload.length, productCountBefore);
  } finally {
    await server.stop();
  }
});
