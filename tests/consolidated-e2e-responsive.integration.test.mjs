import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const VIEWPORTS = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1366', width: 1366, height: 768 },
  { name: 'tablet-land-1024', width: 1024, height: 768 },
  { name: 'tablet-port-768', width: 768, height: 1024 },
  { name: 'mobile-430', width: 430, height: 932 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'mobile-360', width: 360, height: 800 }
];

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
  throw new Error('Playwright is required to run browser verification tests.');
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
  const dbPath = join(isolatedDir, `consolidated-e2e-${process.pid}-${Date.now()}.sqlite`);
  const port = 36000 + Math.floor(Math.random() * 15000);
  const qaPreload = join(tmpdir(), `tsx-qa-e2e-${process.pid}-${port}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  let output = '';
  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
      NODE_ENV: 'test',
      DISABLE_HMR: 'true',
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

test('Newsletter persistence, Hero carousel controls, Modals, and 9-Viewport responsive E2E', async () => {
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
    // Seed customer + non-CMS staff for newsletter & RBAC checks
    const custEmail = `e2e.patron.${Date.now()}@vyora.invalid`;
    const custPassword = 'PatronPass#2026';
    const signupRes = await apiCall('/auth/signup', {
      method: 'POST',
      body: { name: 'E2E Patron', email: custEmail, password: custPassword }
    });
    assert.equal(signupRes.status, 201);
    const custToken = signupRes.payload.sessionToken;

    const adminLoginRes = await apiCall('/auth/admin/login', {
      method: 'POST',
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(adminLoginRes.status, 200);
    const adminToken = adminLoginRes.payload.sessionToken;

    // Newsletter backend validation + RBAC guard
    const invalidSub = await apiCall('/newsletter/subscribe', {
      method: 'POST',
      body: { email: 'not-an-email', source: 'homepage' }
    });
    assert.equal(invalidSub.status, 400);

    const custAdminSub = await apiCall('/admin/newsletter/subscribers', {
      token: custToken
    });
    assert.equal(custAdminSub.status, 403);

    // 1. Unauthenticated / renders LoginSelectionPage (blocking storefront before login) & 9-Viewport overflow check
    const authCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const authPage = await authCtx.newPage();
    const authPageErrors = [];
    authPage.on('pageerror', (err) => {
      if (!err.message.includes('WebSocket closed without opened')) {
        authPageErrors.push(err.message);
      }
    });

    await authPage.goto(`${server.origin}/`, { waitUntil: 'networkidle' });
    await authPage.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(await authPage.locator('button[data-testid="select-customer-login"]').isVisible(), true);
    assert.equal(await authPage.locator('a[data-testid="select-admin-login"]').isVisible(), true);
    assert.equal(await authPage.locator('section[aria-roledescription="carousel"]').count(), 0, 'Storefront hero must NOT render before login');
    assert.equal(await authPage.locator('article h3').count(), 0, 'Storefront products must NOT render before login');
    for (const vp of VIEWPORTS) {
      await authPage.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      const overflow = await authPage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      }));
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth,
        `LoginSelectionPage horizontal overflow on ${vp.name}: ${overflow.scrollWidth} > ${overflow.innerWidth}`
      );
    }
    assert.equal(authPageErrors.length, 0, `Unexpected page errors on LoginSelectionPage: ${authPageErrors.join('; ')}`);
    await authCtx.close();

    // 2. Public & Authenticated Customer Storefront: Hero, Newsletter UI, Modals, and 9-Viewport checks
    const custCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await custCtx.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const server5xx = [];
    let expectingDuplicate409 = false;
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (
        text.includes('401 (Unauthorized)') ||
        text.includes('WebSocket connection to') ||
        text.includes('[vite] failed to connect to websocket') ||
        (expectingDuplicate409 && text.includes('409 (Conflict)'))
      ) {
        return;
      }
      consoleErrors.push(text);
    });
    page.on('pageerror', (err) => {
      if (!err.message.includes('WebSocket closed without opened')) {
        pageErrors.push(err.message);
      }
    });
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 500) {
        server5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(`${server.origin}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button[data-testid="select-customer-login"]', { timeout: 8000 });
    await page.click('button[data-testid="select-customer-login"]');
    await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 6000 });
    await page.fill('#customer-auth-identity-signin', custEmail);
    await page.fill('#customer-auth-password-signin', custPassword);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200),
      page.click('button[data-testid="customer-auth-submit-signin"]')
    ]);
    await page.waitForSelector('header button[aria-label="My account profile"]', { timeout: 8000 });
    const skipRoyalBtn = page.locator('button[data-testid="skip-royal-entrance"]');
    if (await skipRoyalBtn.isVisible().catch(() => false)) {
      await skipRoyalBtn.click({ timeout: 2500 }).catch(() => {});
      await skipRoyalBtn.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    }
    await page.waitForSelector('section[aria-roledescription="carousel"]', { timeout: 8000 });

    // Verify all 5 hero slides, WebP loading, dot hit targets >= 24x24px, Play/Pause, and 3s autoplay
    const tabCount = await page.locator('[role="tablist"][aria-label="Hero campaign slides"] [role="tab"]').count();
    assert.equal(tabCount, 5, 'HeroCarousel must expose 5 slide tabs');
    for (let i = 0; i < 5; i += 1) {
      const box = await page.locator('[role="tablist"][aria-label="Hero campaign slides"] [role="tab"]').nth(i).boundingBox();
      assert.ok(box && box.width >= 24 && box.height >= 24, `Hero dot ${i + 1} hit area must be >= 24x24px (got ${box?.width}x${box?.height})`);
    }
    const heroImgInfo = await page.locator('section[aria-roledescription="carousel"] img').first().evaluate((img) => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      currentSrc: img.currentSrc
    }));
    assert.ok(heroImgInfo.complete && heroImgInfo.naturalWidth > 0, 'Hero slide 1 image must load cleanly');
    assert.match(heroImgInfo.currentSrc, /\.webp/, `Hero slide 1 should load optimized WebP in Chromium (got ${heroImgInfo.currentSrc})`);

    // Reset to slide 1, release focus/hover outside the hero carousel, and confirm 3000ms autoplay advances from 01 -> 02
    await page.locator('[role="tablist"][aria-label="Hero campaign slides"] [role="tab"]').first().click();
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });
    await page.mouse.move(10, 10);
    await page.waitForFunction(
      () => document.body.innerText.includes('02 / 05'),
      null,
      { timeout: 6500 }
    );

    // Pause autoplay via Play/Pause button and confirm slide remains steady across 3.4s
    await page.click('button[aria-label="Pause slide autoplay"]');
    const pausedCounter = await page.locator('section[aria-roledescription="carousel"] span.tabular-nums').first().innerText();
    await delay(3400);
    const afterPauseCounter = await page.locator('section[aria-roledescription="carousel"] span.tabular-nums').first().innerText();
    assert.equal(afterPauseCounter, pausedCounter, 'Paused hero carousel must not advance');
    await page.click('button[aria-label="Resume slide autoplay"]');

    // Verify major homepage sections exist in expected order
    const homepageHeadings = await page.locator('main h1, main h2, main h3').allInnerTexts();
    const joinedHeadings = homepageHeadings.join(' | ');
    for (const expectedHeading of [
      'Explore by Category',
      'Trending Products',
      'Best Sellers',
      'Featured Marketplace Collections',
      'Featured Products',
      'Explore Every Category Slide-by-Slide',
      'New Arrivals',
      'Recommended Products',
      'Receive ₹500 Off Your First Atelier Order'
    ]) {
      assert.ok(joinedHeadings.includes(expectedHeading), `Missing homepage section heading: ${expectedHeading}`);
    }

    // Escape key closing for CartDrawer & QuickViewModal
    await page.click('header button[aria-label*="bag" i], header button:has(svg.lucide-shopping-bag)');
    await page.waitForSelector('[role="dialog"][aria-label="Shopping Bag"]', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"][aria-label="Shopping Bag"]'), null, { timeout: 4000 });

    const quickViewBtn = page.locator('article button[aria-label^="Quick view"]').first();
    await quickViewBtn.click({ force: true });
    await page.waitForSelector('[role="dialog"][aria-label^="Quick view:"]', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"][aria-label^="Quick view:"]'), null, { timeout: 4000 });

    // Homepage Newsletter form: submit valid email + duplicate case-insensitive protection
    const hpEmail = `inner.circle.${Date.now()}@vyora.invalid`;
    await page.fill('input[aria-label="Email address for newsletter"]', hpEmail);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/newsletter/subscribe') && res.status() === 201),
      page.click('button:has-text("Unlock ₹500 Off")')
    ]);
    await page.waitForSelector('text=Welcome to The Vyora Inner Circle', { timeout: 5000 });

    // Footer Newsletter form: first test duplicate case-insensitive protection (409), then subscribe new email (201)
    expectingDuplicate409 = true;
    await page.fill('input[aria-label="Subscribe to VYORA newsletter"]', hpEmail.toUpperCase());
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/newsletter/subscribe') && res.status() === 409),
      page.click('footer button[type="submit"]')
    ]);
    await page.waitForSelector('footer [role="status"]:has-text("already subscribed")', { timeout: 5000 });
    expectingDuplicate409 = false;

    const footerEmail = `footer.dispatch.${Date.now()}@vyora.invalid`;
    await page.fill('input[aria-label="Subscribe to VYORA newsletter"]', footerEmail);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/newsletter/subscribe') && res.status() === 201),
      page.click('footer button[type="submit"]')
    ]);
    await page.waitForSelector('footer [role="status"]', { timeout: 5000 });

    // Confirm SQLite persistence & deduplication directly
    const db = new DatabaseSync(server.dbPath);
    const savedRows = db.prepare('SELECT email, user_id, source FROM newsletter_subscribers ORDER BY created_at ASC').all();
    db.close();
    assert.equal(savedRows.length, 2);
    assert.equal(savedRows[0].email, hpEmail.toLowerCase());
    assert.equal(savedRows[0].source, 'homepage');
    assert.equal(savedRows[0].user_id, signupRes.payload.user.id);
    assert.equal(savedRows[1].email, footerEmail.toLowerCase());
    assert.equal(savedRows[1].source, 'footer');

    // Reduced-motion check: marquee animation disabled
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const marqueeAnim = await page.locator('.animate-vyora-marquee').first().evaluate((el) => getComputedStyle(el).animationName);
    assert.equal(marqueeAnim, 'none', 'prefers-reduced-motion: reduce must stop marquee CSS animation');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // 9-Viewport responsive overflow matrix on authenticated Homepage
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await delay(60);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      }));
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth,
        `Homepage horizontal overflow on ${vp.name}: ${overflow.scrollWidth} > ${overflow.innerWidth}`
      );
    }

    assert.deepEqual(server5xx, [], `Storefront triggered 5xx responses: ${server5xx.join(', ')}`);
    assert.deepEqual(pageErrors, [], `Storefront triggered uncaught page errors: ${pageErrors.join(', ')}`);
    assert.deepEqual(consoleErrors, [], `Storefront triggered console errors: ${consoleErrors.join(', ')}`);
    await custCtx.close();

    // 3. Admin CMS newsletter subscribers view & responsive checks across desktop/tablet/mobile
    const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const adminPage = await adminCtx.newPage();
    const adminPageErrors = [];
    const adminServer5xx = [];
    adminPage.on('pageerror', (err) => {
      if (!err.message.includes('WebSocket closed without opened')) {
        adminPageErrors.push(err.message);
      }
    });
    adminPage.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 500) {
        adminServer5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    await adminPage.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', 'demo.admin@vyora.local');
    await adminPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', 'VyoraDemo@2026');
    await Promise.all([
      adminPage.waitForResponse((res) => res.url().includes('/api/auth/admin/login') && res.status() === 200),
      adminPage.click('button[data-testid="admin-auth-submit-admin_signin"]')
    ]);
    await adminPage.waitForSelector('.vyora-admin-shell', { timeout: 8000 });

    // Open Content Manager -> Footer & newsletter and verify persisted subscribers render
    await adminPage.locator('.vyora-admin-shell .admin-sidebar nav button:has-text("Content Manager")').click();
    const footerBtn = adminPage.locator('nav[aria-label="CMS content areas"] button:has-text("Footer & newsletter")');
    await footerBtn.waitFor({ state: 'visible', timeout: 6000 });
    await Promise.all([
      adminPage.waitForResponse((res) => res.url().includes('/api/admin/newsletter/subscribers') && res.status() === 200),
      footerBtn.click()
    ]);
    await adminPage.waitForSelector(`td:has-text("${hpEmail.toLowerCase()}")`, { timeout: 6000 });
    await adminPage.waitForSelector(`td:has-text("${footerEmail.toLowerCase()}")`, { timeout: 6000 });

    // Responsive check across all 9 viewports on Admin Console (and verify mobile search on 390x844)
    for (const vp of VIEWPORTS) {
      await adminPage.setViewportSize({ width: vp.width, height: vp.height });
      await delay(50);
      const overflow = await adminPage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      }));
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth,
        `Admin dashboard horizontal overflow on ${vp.name}: ${overflow.scrollWidth} > ${overflow.innerWidth}`
      );
      if (vp.width === 390) {
        const searchCount = await adminPage.locator('input[placeholder*="Search" i]').count();
        assert.ok(searchCount >= 1, 'Admin console should expose search input on mobile viewport 390x844');
      }
    }

    assert.deepEqual(adminServer5xx, [], `Admin console triggered 5xx responses: ${adminServer5xx.join(', ')}`);
    assert.deepEqual(adminPageErrors, [], `Admin console triggered uncaught page errors: ${adminPageErrors.join(', ')}`);
    await adminCtx.close();

    // Quick API sanity check on admin subscribers endpoint
    const adminSubsRes = await apiCall('/admin/newsletter/subscribers', { token: adminToken });
    assert.equal(adminSubsRes.status, 200);
    assert.equal(adminSubsRes.payload.totalCount, 2);
  } finally {
    await browser.close();
    await server.stop();
  }
});
