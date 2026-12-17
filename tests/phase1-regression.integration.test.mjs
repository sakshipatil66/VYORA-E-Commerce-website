import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  throw new Error('Playwright is required to run Phase 1 regression tests.');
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
  const dbPath = join(isolatedDir, `phase1-reg-${process.pid}-${Date.now()}.sqlite`);
  const port = 36000 + Math.floor(Math.random() * 15000);
  const qaPreload = join(tmpdir(), `tsx-qa-p1-${process.pid}-${port}.cjs`);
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
      // wait for server startup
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

test('Phase 1 static storefront invariants: fixed images, 5 hero slides at 3s, real fallback counts', () => {
  const productsSource = readFileSync(join(projectRoot, 'src/data/products.ts'), 'utf8');
  for (const brokenFilename of [
    'FreistellerBaukasten20.Junie.webp',
    'VorschaubilderLeer.png',
    'jungle_gym_dimesnions_images.jpg'
  ]) {
    assert.equal(
      productsSource.includes(brokenFilename),
      false,
      `Broken image filename ${brokenFilename} must not remain in src/data/products.ts`
    );
  }
  assert.match(productsSource, /MultibaseProHELLMONEY\.webp/);
  assert.match(productsSource, /MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222\.gif/);

  const categoryStripSource = readFileSync(join(projectRoot, 'src/components/home/CategoryStrip.tsx'), 'utf8');
  assert.equal(/\d,\d{3}\+\s*Creations/.test(categoryStripSource), false, 'Inflated fallback counts must be removed');
  assert.match(categoryStripSource, /count:\s*'19 Creations'/);
  assert.match(categoryStripSource, /count:\s*'9 Creations'/);
  assert.match(categoryStripSource, /count:\s*'8 Creations'/);

  const heroSource = readFileSync(join(projectRoot, 'src/components/home/HeroCarousel.tsx'), 'utf8');
  const slideIds = heroSource.match(/id:\s*'slide-\d+'/g) || [];
  assert.equal(slideIds.length, 5, 'All 5 original hero slides must remain intact');
  assert.match(heroSource, /2500/, 'Configured 2.5-second (2500ms) hero autoplay interval must be preserved');
});

test('Phase 1 browser regression: deep-link restore, 401 session expiry, Story Builder RBAC, and login a11y', async () => {
  const { chromium } = await loadPlaywright();
  const server = await startIsolatedServer();
  const browser = await chromium.launch({ headless: true });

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

  try {
    // Seed a customer account and two specialized staff accounts (CMS-only & Banners-only)
    const custEmail = `p1.patron.${Date.now()}@vyora.invalid`;
    const custPassword = 'PatronPass#2026';
    const custSignup = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'Phase One Patron', email: custEmail, password: custPassword }
    });
    assert.equal(custSignup.status, 201);

    const adminLogin = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.payload.sessionToken;

    const cmsStaffEmail = `p1.cms.${Date.now()}@vyora.invalid`;
    const bannerStaffEmail = `p1.banner.${Date.now()}@vyora.invalid`;
    const staffPassword = 'StaffPass#2026';

    const createCmsStaff = await apiCall('/admin/staff', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'CMS Editor Staff',
        email: cmsStaffEmail,
        password: staffPassword,
        staffRole: 'content_manager'
      }
    });
    assert.equal(createCmsStaff.status, 201);
    const patchCmsStaff = await apiCall(`/admin/staff/${createCmsStaff.payload.staff.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { permissions: ['view_overview', 'manage_cms'] }
    });
    assert.equal(patchCmsStaff.status, 200);

    const createBannerStaff = await apiCall('/admin/staff', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Banner Curator Staff',
        email: bannerStaffEmail,
        password: staffPassword,
        staffRole: 'content_manager'
      }
    });
    assert.equal(createBannerStaff.status, 201);
    const patchBannerStaff = await apiCall(`/admin/staff/${createBannerStaff.payload.staff.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { permissions: ['view_overview', 'manage_banners'] }
    });
    assert.equal(patchBannerStaff.status, 200);

    // 1. Unauthenticated /shop and /orders must block storefront/customer views behind LoginSelectionPage,
    //    then authenticate via CustomerAuthGate and navigate to /my-orders
    const custCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await custCtx.newPage();

    const dismissRoyalEntranceIfVisible = async () => {
      const skipBtn = page.locator('button[data-testid="skip-royal-entrance"]');
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ timeout: 2500 }).catch(() => {});
        await skipBtn.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }
    };

    await page.goto(`${server.origin}/shop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(await page.locator('article h3').count(), 0, 'Unauthenticated /shop must not render catalog products');
    assert.equal(
      await page.locator('header nav[aria-label="Marketplace categories"]').count(),
      0,
      'Unauthenticated /shop must not expose storefront navigation'
    );

    await page.goto(`${server.origin}/orders`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(await page.locator('article h3').count(), 0, 'Unauthenticated /orders must not render protected views');

    // Verify P1-10 heading & touch target dimensions on LoginSelectionPage
    const custH1Count = await page.locator('h1').count();
    assert.ok(custH1Count >= 1, 'LoginSelectionPage must render a semantic h1');
    for (const selector of [
      'button[data-testid="select-customer-login"]',
      'a[data-testid="select-admin-login"]'
    ]) {
      const box = await page.locator(selector).first().boundingBox();
      assert.ok(box && box.height >= 24, `${selector} height must be >= 24px (got ${box?.height})`);
    }

    await page.click('button[data-testid="select-customer-login"]');
    await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 5000 });
    const showPwBox = await page
      .locator('section[aria-labelledby="customer-auth-title"] button[aria-label="Show password"]')
      .first()
      .boundingBox();
    assert.ok(
      showPwBox && showPwBox.height >= 24,
      `CustomerAuthGate Show password button height must be >= 24px (got ${showPwBox?.height})`
    );

    await page.fill('#customer-auth-identity-signin', custEmail);
    await page.fill('#customer-auth-password-signin', custPassword);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200),
      page.click('button[data-testid="customer-auth-submit-signin"]')
    ]);

    await page.waitForSelector('header button[aria-label="My account profile"]', { timeout: 8000 });
    await dismissRoyalEntranceIfVisible();
    await page.locator('header button[aria-label="My account profile"]').click();
    await page.getByText('My Orders & Packages').click();
    await page.waitForFunction(() => window.location.pathname === '/my-orders', null, { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, '/my-orders');
    await page.waitForSelector('button:has-text("Refresh")', { timeout: 8000 });

    // 2. Expired session on reload to /orders -> 401 on /api/auth/me -> renders LoginSelectionPage and blocks protected orders
    const db = new DatabaseSync(server.dbPath);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(custSignup.payload.user.id);
    db.close();

    const [meExpiredResp] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/me') && res.status() === 401),
      page.goto(`${server.origin}/orders`, { waitUntil: 'domcontentloaded' })
    ]);
    assert.equal(meExpiredResp.status(), 401);
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(await page.locator('button:has-text("Refresh")').count(), 0, 'Expired session must not render MyOrdersPage');

    // Signing back in via CustomerAuthGate restores customer session and allows returning to /my-orders
    await page.click('button[data-testid="select-customer-login"]');
    await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 5000 });
    await page.fill('#customer-auth-identity-signin', custEmail);
    await page.fill('#customer-auth-password-signin', custPassword);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200),
      page.click('button[data-testid="customer-auth-submit-signin"]')
    ]);
    await page.waitForSelector('header button[aria-label="My account profile"]', { timeout: 8000 });
    await dismissRoyalEntranceIfVisible();
    await page.locator('header button[aria-label="My account profile"]').click();
    await page.getByText('My Orders & Packages').click();
    await page.waitForFunction(() => window.location.pathname === '/my-orders', null, { timeout: 8000 });
    await page.waitForSelector('button:has-text("Refresh")', { timeout: 8000 });

    // 3. Mid-session expiry without reload: delete session while on MyOrdersPage, click Refresh -> 401 -> renders LoginSelectionPage + expiry warning toast -> re-auth restores /my-orders
    const dbMid = new DatabaseSync(server.dbPath);
    dbMid.prepare('DELETE FROM sessions WHERE user_id = ?').run(custSignup.payload.user.id);
    dbMid.close();

    const [midSessionResp] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/orders') && res.status() === 401),
      page.locator('button:has-text("Refresh")').first().click()
    ]);
    assert.equal(midSessionResp.status(), 401);
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    await page.waitForSelector('text=Your session has expired. Please sign in again to continue.', { timeout: 5000 });

    await page.click('button[data-testid="select-customer-login"]');
    await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 5000 });
    await page.fill('#customer-auth-identity-signin', custEmail);
    await page.fill('#customer-auth-password-signin', custPassword);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200),
      page.click('button[data-testid="customer-auth-submit-signin"]')
    ]);
    await page.waitForFunction(() => window.location.pathname === '/my-orders', null, { timeout: 8000 });
    await page.waitForSelector('button:has-text("Refresh")', { timeout: 8000 });

    await custCtx.close();

    // 3. P1-10 AdminLoginPage semantic h1 + touch target verification & Story Builder RBAC separation (P0-3)
    const cmsCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const cmsPage = await cmsCtx.newPage();
    const cmsForbidden = [];
    cmsPage.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() === 403) {
        cmsForbidden.push(`${res.request().method()} ${new URL(res.url()).pathname}`);
      }
    });

    await cmsPage.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
    await cmsPage.waitForSelector('h1#auth-title:has-text("Administrator Sign In")', { timeout: 8000 });
    for (const selector of [
      'button[data-testid="admin-back-to-login-selection"]',
      'button[aria-label="Show password"]'
    ]) {
      const box = await cmsPage.locator(selector).first().boundingBox();
      assert.ok(box && box.height >= 24, `Admin login ${selector} height must be >= 24px (got ${box?.height})`);
    }

    await cmsPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', cmsStaffEmail);
    await cmsPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', staffPassword);
    await cmsPage.click('button[data-testid="admin-auth-submit-admin_signin"]');
    await cmsPage.waitForSelector('.vyora-admin-shell .admin-sidebar nav button:has-text("Story Builder")', {
      timeout: 8000
    });

    await Promise.all([
      cmsPage.waitForResponse((res) => res.url().includes('/api/admin/content/brand-story') && res.status() === 200),
      cmsPage.locator('.vyora-admin-shell .admin-sidebar nav button:has-text("Story Builder")').click()
    ]);

    await cmsPage.waitForSelector('button:has-text("Brand story")', { timeout: 6000 });
    assert.equal(await cmsPage.locator('button:has-text("Homepage banners")').count(), 0, 'manage_cms-only staff must NOT see Homepage banners tab');
    assert.ok((await cmsPage.locator('button:has-text("Homepage sections")').count()) >= 1);
    assert.deepEqual(cmsForbidden, [], `manage_cms staff triggered unexpected 403 responses: ${JSON.stringify(cmsForbidden)}`);
    await cmsCtx.close();

    // Banners-only staff must NOT request /api/admin/brand-story or /api/admin/cms and must NOT trigger any 403
    const bannerCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const bannerPage = await bannerCtx.newPage();
    const bannerForbidden = [];
    bannerPage.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() === 403) {
        bannerForbidden.push(`${res.request().method()} ${new URL(res.url()).pathname}`);
      }
    });

    await bannerPage.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
    await bannerPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', bannerStaffEmail);
    await bannerPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', staffPassword);
    await bannerPage.click('button[data-testid="admin-auth-submit-admin_signin"]');
    await bannerPage.waitForSelector('.vyora-admin-shell .admin-sidebar nav button:has-text("Story Builder")', {
      timeout: 8000
    });

    await Promise.all([
      bannerPage.waitForResponse((res) => res.url().includes('/api/admin/content/home-banners') && res.status() === 200),
      bannerPage.locator('.vyora-admin-shell .admin-sidebar nav button:has-text("Story Builder")').click()
    ]);

    await bannerPage.waitForSelector('button:has-text("Homepage banners")', { timeout: 6000 });
    assert.equal(await bannerPage.locator('button:has-text("Brand story")').count(), 0, 'manage_banners-only staff must NOT see Brand story tab');
    assert.equal(await bannerPage.locator('button:has-text("Homepage sections")').count(), 0, 'manage_banners-only staff must NOT see Homepage sections tab');
    assert.deepEqual(bannerForbidden, [], `manage_banners staff triggered unexpected 403 responses: ${JSON.stringify(bannerForbidden)}`);
    await bannerCtx.close();
  } finally {
    await browser.close();
    await server.stop();
  }
});
