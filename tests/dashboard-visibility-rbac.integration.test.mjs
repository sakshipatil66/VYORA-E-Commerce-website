import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const require = createRequire(import.meta.url);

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
  throw new Error('Playwright is required to run dashboard visibility browser regression tests.');
};

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const startIsolatedServer = async () => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `dashboard-rbac-${process.pid}-${Date.now()}.sqlite`);
  const port = 36000 + Math.floor(Math.random() * 15000);
  const qaPreload = join(tmpdir(), `tsx-qa-dash-${process.pid}-${port}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  let output = '';
  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
      NODE_ENV: 'test',
      VYORA_TEST_MODE: '1',
      RAZORPAY_MODE: 'test',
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
      // waiting for server startup
    }
    await delay(200);
  }
  assert.ok(ready, `Isolated server failed to start on ${origin}.\n${output}`);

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

test('Dashboard visibility & RBAC regression across Super Admin, Admin, Staff, and Customer logins', async () => {
  const { chromium } = await loadPlaywright();
  const server = await startIsolatedServer();
  const browser = await chromium.launch({ headless: true });

  try {
    const apiCall = async (path, { method = 'GET', token, body } = {}) => {
      const response = await fetch(`${server.baseUrl}${path}`, {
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

    // Log in as seeded isolated Super Admin via dedicated /auth/admin/login route
    const superLogin = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(superLogin.status, 200);
    const superToken = superLogin.payload.sessionToken;

    // Admin credentials must be rejected on customer /auth/login route (403)
    const adminOnCustLogin = await apiCall('/auth/login', {
      method: 'POST',
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(adminOnCustLogin.status, 403);

    // Create sample Admin, Staff (analyst & order_manager), and Customer accounts in isolated DB
    const sampleAdminRes = await apiCall('/admin/staff', {
      method: 'POST',
      token: superToken,
      body: {
        name: 'Sample Store Admin',
        email: 'sample.admin.qa@vyora.invalid',
        password: 'SampleAdmin#2026',
        staffRole: 'admin'
      }
    });
    assert.equal(sampleAdminRes.status, 201);

    const analystRes = await apiCall('/admin/staff', {
      method: 'POST',
      token: superToken,
      body: {
        name: 'Sample Analyst Staff',
        email: 'sample.analyst.qa@vyora.invalid',
        password: 'SampleStaff#2026',
        staffRole: 'analyst'
      }
    });
    assert.equal(analystRes.status, 201);

    // Also test legacy/edge-case DB rows in isolated SQLite:
    // (a) Admin with default empty permissions_json ('[]') and mixed-case staff_role
    // (b) Direct role='super_admin' with NULL staff_role
    const db = new DatabaseSync(server.dbPath);
    const demoRow = db.prepare("SELECT password_hash FROM users WHERE email = 'demo.admin@vyora.local'").get();
    db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at)
      VALUES ('qa-admin-legacy-empty', 'Legacy Empty Admin', 'legacy.admin.qa@vyora.invalid', '', ?, 'Admin', 'Admin', '[]', 'Silver', '[]', 1, datetime('now'), datetime('now'))
    `).run(demoRow.password_hash);
    db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at)
      VALUES ('qa-direct-super-role', 'Direct Super Role', 'direct.super.qa@vyora.invalid', '', ?, 'super_admin', NULL, '[]', 'Silver', '[]', 1, datetime('now'), datetime('now'))
    `).run(demoRow.password_hash);
    db.close();

    // Verify PATCH /api/admin/staff refuses clearing all permissions
    const emptyPatch = await apiCall(`/admin/staff/${encodeURIComponent(analystRes.payload.staff.id)}`, {
      method: 'PATCH',
      token: superToken,
      body: { permissions: [] }
    });
    assert.equal(emptyPatch.status, 400);

    // Sign up isolated Customer & confirm Customer cannot log in on /auth/admin/login (403)
    const customerSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: {
        name: 'Sample Customer',
        email: 'sample.customer.qa@vyora.invalid',
        password: 'CustomerPass#2026'
      }
    });
    assert.equal(customerSignup.status, 201);
    const customerToken = customerSignup.payload.sessionToken;

    const custOnAdminLogin = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'sample.customer.qa@vyora.invalid', password: 'CustomerPass#2026' }
    });
    assert.equal(custOnAdminLogin.status, 403);

    // Verify API-level RBAC boundaries: admin and super_admin share all 23 permissions
    const adminLoginRes = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'sample.admin.qa@vyora.invalid', password: 'SampleAdmin#2026' }
    });
    assert.equal(adminLoginRes.status, 200);
    assert.deepEqual(
      [...(adminLoginRes.payload.user.permissions || [])].sort(),
      [...(superLogin.payload.user.permissions || [])].sort(),
      'Admin and Super Admin must have identical effective permission sets (23/23)'
    );
    assert.equal((await apiCall('/admin/staff', { token: adminLoginRes.payload.sessionToken })).status, 200);
    assert.equal((await apiCall('/admin/settings', { token: adminLoginRes.payload.sessionToken })).status, 200);
    assert.equal((await apiCall('/admin/analytics?range=30d&granularity=daily', { token: adminLoginRes.payload.sessionToken })).status, 200);

    const analystLoginRes = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'sample.analyst.qa@vyora.invalid', password: 'SampleStaff#2026' }
    });
    assert.equal(analystLoginRes.status, 200);
    assert.equal((await apiCall('/admin/analytics?range=30d&granularity=daily', { token: analystLoginRes.payload.sessionToken })).status, 200);
    assert.equal((await apiCall('/admin/products', { token: analystLoginRes.payload.sessionToken })).status, 403);

    assert.equal((await apiCall('/admin/summary', { token: customerToken })).status, 403);
    assert.equal((await apiCall('/admin/staff', { token: customerToken })).status, 403);

    // Helper to sign in via dedicated /admin/login portal or / customer portal
    const signInAdminViaUi = async (page, email, password, { startPath = '/admin/login' } = {}) => {
      const apiFailures = [];
      page.on('response', (res) => {
        if (res.url().includes('/api/') && res.status() >= 400 && !res.url().includes('/api/auth/me')) {
          apiFailures.push(`${res.status()} ${new URL(res.url()).pathname}`);
        }
      });

      await page.goto(`${server.origin}${startPath}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('section[aria-labelledby="auth-title"] input[autocomplete="username"]', { timeout: 6000 });
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', email);
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', password);
      await page.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await page.waitForTimeout(1200);

      return { apiFailures };
    };

    const signInCustomerViaUi = async (page, email, password, { startPath = '/' } = {}) => {
      const apiFailures = [];
      page.on('response', (res) => {
        if (res.url().includes('/api/') && res.status() >= 400 && !res.url().includes('/api/auth/me')) {
          apiFailures.push(`${res.status()} ${new URL(res.url()).pathname}`);
        }
      });

      await page.goto(`${server.origin}${startPath}`, { waitUntil: 'networkidle' });
      await page.locator('button[data-testid="select-customer-login"]').click();
      await page.waitForSelector('section[aria-labelledby="customer-auth-title"] input[autocomplete="username"]', { timeout: 6000 });
      await page.fill('section[aria-labelledby="customer-auth-title"] input[autocomplete="username"]', email);
      await page.fill('section[aria-labelledby="customer-auth-title"] input[autocomplete="current-password"]', password);
      await page.click('section[aria-labelledby="customer-auth-title"] button[type="submit"]');
      await page.waitForTimeout(1200);

      return { apiFailures };
    };

    const moduleNavButtonsSelector = '.vyora-admin-shell .admin-sidebar nav button:not(.admin-nav-group-toggle)';
    const groupToggleSelector = '.vyora-admin-shell .admin-sidebar nav button.admin-nav-group-toggle';

    // 1. Super Admin login via /admin -> redirects to /admin/login -> opens Complete Super Admin Dashboard
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const { apiFailures } = await signInAdminViaUi(page, 'demo.admin@vyora.local', 'VyoraDemo@2026', {
        startPath: '/admin'
      });
      assert.deepEqual(apiFailures, [], `Super Admin login should have no failing API requests: ${apiFailures.join(', ')}`);
      assert.equal(new URL(page.url()).pathname, '/admin');
      await page.waitForSelector(moduleNavButtonsSelector, { timeout: 8000 });
      assert.equal(await page.locator('.vyora-admin-shell').isVisible(), true);
      const navLabels = await page.locator(moduleNavButtonsSelector).allTextContents();
      assert.ok(navLabels.some((t) => t.includes('Overview')), 'Super Admin must see Overview');
      assert.ok(navLabels.some((t) => t.includes('Staff & permissions')), 'Super Admin must see Staff & permissions');
      assert.ok(navLabels.some((t) => t.includes('General settings')), 'Super Admin must see General settings');
      assert.equal((await page.locator('.vyora-admin-shell main').textContent())?.includes('Access restricted'), false);
      // Verify reload keeps Super Admin Dashboard visible
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.vyora-admin-shell', { timeout: 8000 });
      assert.equal(await page.locator('.vyora-admin-shell').isVisible(), true);
      await ctx.close();
    }

    // 1b. Direct role='super_admin' (normalized from DB role column) -> Super Admin Dashboard visible
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const { apiFailures } = await signInAdminViaUi(page, 'direct.super.qa@vyora.invalid', 'VyoraDemo@2026');
      assert.deepEqual(apiFailures, []);
      assert.equal(new URL(page.url()).pathname, '/admin');
      await page.waitForSelector(moduleNavButtonsSelector, { timeout: 8000 });
      const navLabels = await page.locator(moduleNavButtonsSelector).allTextContents();
      assert.ok(navLabels.some((t) => t.includes('Staff & permissions')), 'Normalized super_admin role must open Super Admin Dashboard');
      await ctx.close();
    }

    // 2. Admin login (standard & legacy empty permissions_json='[]') -> Full 25-tab Admin Dashboard visible with Staff & General Settings
    for (const adminEmail of ['sample.admin.qa@vyora.invalid', 'legacy.admin.qa@vyora.invalid']) {
      const pass = adminEmail.startsWith('legacy.') ? 'VyoraDemo@2026' : 'SampleAdmin#2026';
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const { apiFailures } = await signInAdminViaUi(page, adminEmail, pass);
      assert.deepEqual(apiFailures, [], `Admin (${adminEmail}) login should not emit 403/500 errors`);
      assert.equal(new URL(page.url()).pathname, '/admin');
      await page.waitForSelector(moduleNavButtonsSelector, { timeout: 8000 });
      const navLabels = await page.locator(moduleNavButtonsSelector).allTextContents();
      assert.ok(navLabels.some((t) => t.includes('Overview')), `Admin (${adminEmail}) must see Overview`);
      assert.ok(navLabels.some((t) => t.includes('Products')), `Admin (${adminEmail}) must see Products`);
      assert.ok(navLabels.some((t) => t.includes('Orders')), `Admin (${adminEmail}) must see Orders`);
      assert.ok(navLabels.some((t) => t.includes('Staff & permissions')), `Admin (${adminEmail}) must see Staff & permissions`);
      assert.ok(navLabels.some((t) => t.includes('General settings')), `Admin (${adminEmail}) must see General settings`);
      assert.equal((await page.locator('.vyora-admin-shell main').textContent())?.includes('Access restricted'), false);
      await ctx.close();
    }

    // 3. Staff login (Analyst) -> Role-restricted dashboard visible with zero 403 errors on login
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const { apiFailures } = await signInAdminViaUi(page, 'sample.analyst.qa@vyora.invalid', 'SampleStaff#2026');
      assert.deepEqual(apiFailures, [], `Analyst login must not trigger 403 /api/orders error: ${apiFailures.join(', ')}`);
      assert.equal(new URL(page.url()).pathname, '/admin');
      await page.waitForSelector(moduleNavButtonsSelector, { timeout: 8000 });
      const navLabels = await page.locator(moduleNavButtonsSelector).allTextContents();
      assert.deepEqual(
        navLabels.map((t) => t.replace(/\d+$/, '').trim()),
        ['Overview', 'Reports', 'Business insights'],
        'Analyst must see only authorized modules'
      );
      const groupLabels = await page.locator(groupToggleSelector).allTextContents();
      assert.deepEqual(
        groupLabels.map((t) => t.trim()),
        ['Workspace', 'Customers & growth'],
        'Analyst must see only sidebar groups containing authorized modules'
      );
      assert.equal((await page.locator('.vyora-admin-shell main').textContent())?.includes('Access restricted'), false);
      await ctx.close();
    }

    // 4. Customer login via Header Customer Login modal -> Storefront visible, AdminDashboard & /admin/login strictly blocked
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await signInCustomerViaUi(page, 'sample.customer.qa@vyora.invalid', 'CustomerPass#2026', {
        startPath: '/'
      });
      await page.locator('header button[aria-label="My account profile"]').waitFor({ timeout: 8000 });

      // Logged-in customer attempting to open /admin or /admin/login is blocked and redirected to /
      await page.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      assert.equal(await page.locator('.vyora-admin-shell').isVisible().catch(() => false), false, 'Customer must never see AdminDashboard');
      assert.equal(new URL(page.url()).pathname, '/');
      const toasts = await page.locator('.fixed.bottom-4 span').allTextContents();
      assert.ok(toasts.some((text) => text.includes('Administrator access is required')), 'Customer visiting /admin must see access warning');

      await page.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      assert.equal(await page.locator('.vyora-admin-shell').isVisible().catch(() => false), false);
      assert.equal(new URL(page.url()).pathname, '/');

      // Customer Dashboard (Profile page) visibly renders without any Admin Dashboard button
      await page.locator('header button[aria-label="My account profile"]').click();
      await page.waitForSelector('h1:has-text("Sample Customer")', { timeout: 5000 });
      assert.equal(await page.locator('h1:has-text("Sample Customer")').isVisible(), true);
      assert.equal(await page.locator('button:has-text("Open Admin Dashboard")').count(), 0);

      // Customer credentials entered on /admin/login must be rejected with 403
      await page.locator('header button[aria-label="My account profile"]').click();
      await page.getByRole('button', { name: 'Sign Out' }).click();
      await page.waitForSelector('button[data-testid="select-customer-login"]', { timeout: 6000 });
      await page.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
      await page.waitForSelector('section[aria-labelledby="auth-title"] input[autocomplete="username"]', { timeout: 6000 });
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', 'sample.customer.qa@vyora.invalid');
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', 'CustomerPass#2026');
      await page.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await page.waitForSelector('section[aria-labelledby="auth-title"] [role="alert"]', { timeout: 5000 });
      assert.equal(await page.locator('.vyora-admin-shell').isVisible().catch(() => false), false);

      await ctx.close();
    }

    // 5. Delayed /api/auth/me 401 race condition must NOT clobber freshly acquired Admin session token
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      let releaseDelayedMe;
      const meIntercepted = new Promise((resolveIntercept) => {
        page.route('**/api/auth/me', async (route) => {
          const authHeader = route.request().headers()['authorization'] || '';
          if (!authHeader) {
            await new Promise((res) => { releaseDelayedMe = res; });
            resolveIntercept();
          }
          await route.continue();
        }, { times: 1 });
      });

      await page.goto(`${server.origin}/admin/login`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('section[aria-labelledby="auth-title"] input[autocomplete="username"]', { timeout: 8000 });
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', 'demo.admin@vyora.local');
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', 'VyoraDemo@2026');
      await page.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await page.waitForSelector('.vyora-admin-shell', { timeout: 8000 });
      releaseDelayedMe?.();
      await Promise.race([meIntercepted, delay(1500)]);
      await page.waitForTimeout(800);
      assert.equal(await page.locator('.vyora-admin-shell').isVisible(), true, 'Delayed 401 /api/auth/me must not evict AdminDashboard');
      await ctx.close();
    }

    // 6. Cross-site iframe embed (where SameSite=Lax cookies are blocked) preserves AdminDashboard across reload for Super Admin & Admin
    {
      const http = await import('node:http');
      const hostServer = http.createServer((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<!doctype html><html><body><iframe id="app" src="${server.origin}/admin" style="width:1280px;height:800px"></iframe></body></html>`);
      });
      await new Promise((resolveListen) => hostServer.listen(0, 'localhost', resolveListen));
      const { port: hostPort } = hostServer.address();
      try {
        for (const [email, pass] of [
          ['demo.admin@vyora.local', 'VyoraDemo@2026'],
          ['sample.admin.qa@vyora.invalid', 'SampleAdmin#2026']
        ]) {
          const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
          const page = await ctx.newPage();
          await page.goto(`http://localhost:${hostPort}/`, { waitUntil: 'networkidle' });
          const frame = page.frameLocator('#app');
          await frame.locator('section[aria-labelledby="auth-title"] input[autocomplete="username"]').waitFor({ timeout: 8000 });
          await frame.locator('section[aria-labelledby="auth-title"] input[autocomplete="username"]').fill(email);
          await frame.locator('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]').fill(pass);
          await frame.locator('section[aria-labelledby="auth-title"] button[type="submit"]').click();
          await frame.locator('.vyora-admin-shell').waitFor({ timeout: 8000 });
          assert.equal(await frame.locator('.vyora-admin-shell').isVisible(), true);
          // Reload the embedded iframe directly at /admin without cookies
          const childFrame = page.frames().find((f) => f.url().startsWith(server.origin));
          assert.ok(childFrame, 'Expected embedded VYORA frame');
          await childFrame.evaluate(() => window.location.reload());
          await frame.locator('.vyora-admin-shell .admin-sidebar nav button').first().waitFor({ timeout: 8000 });
          assert.equal(await frame.locator('.vyora-admin-shell').isVisible(), true, `Cross-site iframe reload must keep AdminDashboard visible for ${email}`);
          await ctx.close();
        }
      } finally {
        await new Promise((resolveClose) => hostServer.close(resolveClose));
      }
    }

    // 7. Mobile viewport & direct /admin navigation after /admin/login
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await signInAdminViaUi(page, 'sample.admin.qa@vyora.invalid', 'SampleAdmin#2026', { startPath: '/admin/login' });
      await page.waitForSelector('.vyora-admin-shell', { timeout: 8000 });
      await page.goto(`${server.origin}/`, { waitUntil: 'networkidle' });
      await page.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.vyora-admin-shell', { timeout: 8000 });
      assert.equal(await page.locator('.vyora-admin-shell').isVisible(), true);
      await ctx.close();
    }
  } finally {
    await browser.close();
    await server.stop();
  }
});
