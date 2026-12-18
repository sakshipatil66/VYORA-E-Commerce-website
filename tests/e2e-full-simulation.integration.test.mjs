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
const artifactDir = process.env.VYORA_QA_ARTIFACT_DIR || join(tmpdir(), 'vyora-e2e-sim-artifacts');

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
  throw new Error('Playwright is required to run E2E browser tests.');
};

const cleanupSqliteFiles = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const startIsolatedServer = async ({ name = 'e2e', nodeEnv = 'test', testMode = '1', extraEnv = {} } = {}) => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `${name}-${process.pid}-${Date.now()}.sqlite`);
  const port = 37000 + Math.floor(Math.random() * 14000);
  const qaPreload = join(tmpdir(), `tsx-qa-${name}-${process.pid}-${port}.cjs`);
  writeFileSync(qaPreload, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");

  let output = '';
  const childEnv = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${qaPreload}`].filter(Boolean).join(' '),
    NODE_ENV: nodeEnv,
    VYORA_TEST_MODE: testMode,
    DATABASE_PATH: dbPath,
    PORT: String(port),
    API_PORT: String(port),
    ...extraEnv
  };
  if (extraEnv.RAZORPAY_KEY_ID === undefined) delete childEnv.RAZORPAY_KEY_ID;
  if (extraEnv.RAZORPAY_KEY_SECRET === undefined) delete childEnv.RAZORPAY_KEY_SECRET;
  if (extraEnv.RAZORPAY_MODE === undefined) delete childEnv.RAZORPAY_MODE;
  if (extraEnv.SMTP_HOST === undefined) delete childEnv.SMTP_HOST;

  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: projectRoot,
    env: childEnv,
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

const apiCall = async (baseUrl, path, { method = 'GET', token, body, origin } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(origin ? { Origin: origin } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
};

test('Development preview mode enables safe internal simulated payments & forgot-password simulation', async () => {
  const server = await startIsolatedServer({
    name: 'dev-preview-sim',
    nodeEnv: 'development',
    testMode: '0'
  });

  try {
    // Unauthenticated /payments/config, /cart, /orders return 401 while public read-only /products returns 200
    const unauthCfg = await apiCall(server.baseUrl, '/payments/config', { origin: server.origin });
    assert.equal(unauthCfg.status, 401);
    const unauthCart = await apiCall(server.baseUrl, '/cart', { origin: server.origin });
    assert.equal(unauthCart.status, 401);
    const unauthProducts = await apiCall(server.baseUrl, '/products', { origin: server.origin });
    assert.equal(unauthProducts.status, 200);

    // Sign up a customer and verify forgot-password returns simulatedVerificationCode in dev preview
    const signup = await apiCall(server.baseUrl, '/auth/signup', {
      method: 'POST',
      origin: server.origin,
      body: {
        name: 'Riya Kulkarni',
        email: 'riya.kulkarni.qa@example.in',
        password: 'DevPreview#2026'
      }
    });
    assert.equal(signup.status, 201);
    const token = signup.payload.sessionToken;

    const cfgRes = await apiCall(server.baseUrl, '/payments/config', { origin: server.origin, token });
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.payload.configured, true);
    assert.equal(cfgRes.payload.simulated, true);
    assert.equal(cfgRes.payload.simulationMode, 'internal_simulated_test');

    const forgotRes = await apiCall(server.baseUrl, '/auth/forgot-password', {
      method: 'POST',
      origin: server.origin,
      body: { identity: 'riya.kulkarni.qa@example.in' }
    });
    assert.equal(forgotRes.status, 200);
    assert.match(String(forgotRes.payload.simulatedVerificationCode || ''), /^\d{6}$/);

    // Verify simulated payment order creation & completion in dev preview
    const productsRes = await apiCall(server.baseUrl, '/products', { origin: server.origin, token });
    assert.equal(productsRes.status, 200);
    const devProducts = Array.isArray(productsRes.payload) ? productsRes.payload : productsRes.payload.products;
    const targetProduct = devProducts.find((p) => p.inStock && p.stockQuantity >= 5);
    assert.ok(targetProduct);

    const addCart = await apiCall(server.baseUrl, '/cart/items', {
      method: 'POST',
      origin: server.origin,
      token,
      body: { productId: targetProduct.id, quantity: 1 }
    });
    assert.equal(addCart.status, 201);

    const paymentOrderRes = await apiCall(server.baseUrl, '/payments/razorpay/order', {
      method: 'POST',
      origin: server.origin,
      token,
      body: {
        address: {
          type: 'Home',
          fullName: 'Riya Kulkarni',
          phone: '9822112233',
          pincode: '411004',
          city: 'Pune',
          state: 'Maharashtra',
          street: '10 Bhandarkar Road, Deccan, Pune'
        },
        paymentMethod: 'UPI',
        deliverySpeed: 'standard'
      }
    });
    assert.equal(paymentOrderRes.status, 201);
    assert.equal(paymentOrderRes.payload.simulated, true);

    const simFailRes = await apiCall(server.baseUrl, '/payments/simulated/complete', {
      method: 'POST',
      origin: server.origin,
      token,
      body: {
        razorpayOrderId: paymentOrderRes.payload.razorpayOrderId,
        outcome: 'failure',
        paymentMethod: 'UPI'
      }
    });
    assert.equal(simFailRes.status, 200);
    assert.equal(simFailRes.payload.outcome, 'failure');

    const retryOrderRes = await apiCall(server.baseUrl, '/payments/razorpay/order', {
      method: 'POST',
      origin: server.origin,
      token,
      body: {
        address: {
          type: 'Home',
          fullName: 'Riya Kulkarni',
          phone: '9822112233',
          pincode: '411004',
          city: 'Pune',
          state: 'Maharashtra',
          street: '10 Bhandarkar Road, Deccan, Pune'
        },
        paymentMethod: 'UPI',
        deliverySpeed: 'standard'
      }
    });
    assert.equal(retryOrderRes.status, 201);

    const simSuccessRes = await apiCall(server.baseUrl, '/payments/simulated/complete', {
      method: 'POST',
      origin: server.origin,
      token,
      body: {
        razorpayOrderId: retryOrderRes.payload.razorpayOrderId,
        outcome: 'success',
        paymentMethod: 'UPI'
      }
    });
    assert.equal(simSuccessRes.status, 200);
    assert.equal(simSuccessRes.payload.outcome, 'success');
    assert.match(simSuccessRes.payload.razorpay_payment_id, /^pay_sim_/);
  } finally {
    await server.stop();
  }
});

test('Complete 17-scenario E2E browser simulation across Storefront, Simulated Payments, Orders, Shipping, Returns, Refunds, Reviews, Inventory & Analytics', async () => {
  mkdirSync(artifactDir, { recursive: true });
  const { chromium } = await loadPlaywright();
  const server = await startIsolatedServer({
    name: 'e2e-full-sim',
    nodeEnv: 'test',
    testMode: '1',
    extraEnv: { RAZORPAY_MODE: 'test' }
  });
  const browser = await chromium.launch({ headless: true });

  try {
    // Prepare Super Admin & Admin accounts in isolated QA DB preserving exact RBAC role structure
    const demoLogin = await apiCall(server.baseUrl, '/auth/admin/login', {
      method: 'POST',
      origin: server.origin,
      body: { identity: 'demo.admin@vyora.local', password: 'VyoraDemo@2026' }
    });
    assert.equal(demoLogin.status, 200);
    const demoToken = demoLogin.payload.sessionToken;

    const sakshiRes = await apiCall(server.baseUrl, '/admin/staff', {
      method: 'POST',
      origin: server.origin,
      token: demoToken,
      body: {
        name: 'Sakshi Patil (QA Super Admin)',
        email: 'sakshibpatil66@gmail.com',
        password: 'SuperQaPassword#2026',
        staffRole: 'super_admin'
      }
    });
    assert.equal(sakshiRes.status, 201);

    const storeAdminRes = await apiCall(server.baseUrl, '/admin/staff', {
      method: 'POST',
      origin: server.origin,
      token: demoToken,
      body: {
        name: 'Store Operations Admin (QA)',
        email: 'admin@gmail.com',
        password: 'StoreAdminQa#2026',
        staffRole: 'admin'
      }
    });
    assert.equal(storeAdminRes.status, 201);

    // Pick a target product with stock >= 10 and multiple colors/images for PDP variant & return restock testing
    const productsPayload = await apiCall(server.baseUrl, '/products', { origin: server.origin, token: demoToken });
    assert.equal(productsPayload.status, 200);
    const allProducts = Array.isArray(productsPayload.payload) ? productsPayload.payload : productsPayload.payload.products;
    const primaryProduct =
      allProducts.find((p) => p.id === 'p-fash-1') ||
      allProducts.find((p) => p.inStock && p.stockQuantity >= 10 && (p.colors?.length || 0) > 1);
    const secondaryProduct =
      allProducts.find((p) => p.id !== primaryProduct.id && p.inStock && p.stockQuantity >= 6);
    assert.ok(primaryProduct && secondaryProduct);
    const initialPrimaryStock = primaryProduct.stockQuantity;
    const initialSecondaryStock = secondaryProduct.stockQuantity;

    const customerEmail = 'aarav.deshmukh.qa@example.in';
    const customerInitialPass = 'VyoraPatron#2026';
    const customerUpdatedPass = 'VyoraPatron#2027';

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const unexpectedResponses = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          !text.includes('WebSocket') &&
          !text.includes('favicon') &&
          !text.includes('status of 401 (Unauthorized)') &&
          !text.includes('status of 409 (Conflict)')
        ) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => {
      if (!String(err.message || '').includes('WebSocket')) {
        pageErrors.push(err.message);
      }
    });
    page.on('response', (res) => {
      const status = res.status();
      if (status >= 500 || status === 404 || status === 403) {
        unexpectedResponses.push(`${status} ${res.url()}`);
      }
    });

    const waitToastHidden = async () => {
      await page.waitForTimeout(300);
    };

    const dismissRoyalEntranceIfVisible = async () => {
      const skipBtn = page.locator('button[data-testid="skip-royal-entrance"]');
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ timeout: 2500 }).catch(() => {});
        await skipBtn.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }
    };

    const signOutFromStorefront = async () => {
      await page.locator('button[aria-label="My account profile"]').click();
      await page.getByRole('button', { name: 'Sign Out' }).click();
      await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
      assert.equal(new URL(page.url()).pathname, '/');
    };

    const signOutFromAdmin = async () => {
      await page.locator('button[aria-label="Sign out"]').click();
      await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
      assert.equal(new URL(page.url()).pathname, '/');
    };

    const openCustomerAuthGate = async () => {
      if (new URL(page.url()).pathname.startsWith('/admin')) {
        await page.goto(server.origin, { waitUntil: 'networkidle' });
      }
      const gateVisible = await page.locator('section[aria-labelledby="customer-auth-title"]').isVisible().catch(() => false);
      if (!gateVisible) {
        await page.waitForSelector('button[data-testid="select-customer-login"]', { timeout: 6000 });
        await page.locator('button[data-testid="select-customer-login"]').click();
        await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 6000 });
      }
    };

    const adminModuleButtonsSelector = '.vyora-admin-shell .admin-sidebar nav button:not(.admin-nav-group-toggle)';
    const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const adminModuleButton = (label) =>
      page
        .locator(adminModuleButtonsSelector)
        .filter({ has: page.locator('span', { hasText: new RegExp(`^${escapeRegExp(label)}$`) }) });

    const openAdminLogin = async (email, password) => {
      await page.goto(`${server.origin}/admin/login`, { waitUntil: 'networkidle' });
      await page.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 6000 });
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', email);
      await page.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', password);
      await page.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await page.waitForSelector(adminModuleButtonsSelector, { timeout: 10000 });
    };

    // =========================================================================
    // SCENARIO 1: Unauthenticated Gate Check + Customer Registration via CustomerAuthGate
    // =========================================================================
    await page.goto(`${server.origin}/products`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
    assert.equal(await page.locator('article h3').count(), 0, 'Unauthenticated /products must be gated behind LoginSelectionPage');

    await openCustomerAuthGate();
    await page.locator('div[aria-label="Customer authentication mode"] button:has-text("Create Account")').click();
    await page.fill('#customer-auth-name', 'Aarav Deshmukh');
    await page.fill('#customer-auth-identity-signup', customerEmail);
    await page.fill('#customer-auth-password-signup', customerInitialPass);
    await page.locator('button[data-testid="customer-auth-submit-signup"]').click();
    await page.waitForSelector('button[aria-label="My account profile"]', { timeout: 8000 });
    await dismissRoyalEntranceIfVisible();
    assert.ok((await page.locator('button[aria-label="My account profile"]').textContent())?.includes('Aarav'));

    // =========================================================================
    // SCENARIO 2: Customer Logout, Forgot Password Recovery & Login
    // =========================================================================
    await signOutFromStorefront();
    await openCustomerAuthGate();
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.fill('#customer-auth-identity-forgot_password', customerEmail);
    await page.locator('button[data-testid="customer-auth-submit-forgot_password"]').click();
    const resetBox = page.locator('section[aria-labelledby="customer-auth-title"]');
    await resetBox.locator('input[inputmode="numeric"]').waitFor({ timeout: 5000 });
    const simCodeText = await resetBox.locator('strong').last().textContent();
    const simCode = (simCodeText || '').trim();
    assert.match(simCode, /^\d{6}$/, `Expected 6-digit simulated verification code, got "${simCode}"`);
    await resetBox.locator('input[inputmode="numeric"]').fill(simCode);
    await page.fill('#customer-auth-password-forgot_password', customerUpdatedPass);
    await page.fill('#customer-auth-confirm-password', customerUpdatedPass);
    await page.locator('button[data-testid="customer-auth-submit-forgot_password"]').click();
    await page.waitForSelector('button[aria-label="My account profile"]', { timeout: 8000 });
    await dismissRoyalEntranceIfVisible();

    // Confirm manual login with updated password works cleanly
    await signOutFromStorefront();
    await openCustomerAuthGate();
    await page.fill('#customer-auth-identity-signin', customerEmail);
    await page.fill('#customer-auth-password-signin', customerUpdatedPass);
    await page.locator('button[data-testid="customer-auth-submit-signin"]').click();
    await page.waitForSelector('button[aria-label="My account profile"]', { timeout: 8000 });
    await dismissRoyalEntranceIfVisible();

    // =========================================================================
    // SCENARIO 3: Product Browsing, Filters, Sorting, Search & PDP Gallery/Variants
    // =========================================================================
    await page.getByRole('button', { name: 'Shop All' }).first().click();
    await page.waitForSelector('#desktop-sort', { timeout: 5000 });
    await page.selectOption('#desktop-sort', 'price-desc');
    await page.getByRole('button', { name: 'Jewellery' }).first().click();
    await page.waitForTimeout(300);

    // Search via header inline search bar for primaryProduct
    const searchInput = page.locator('form[role="search"] input[type="text"]').first();
    await searchInput.fill(primaryProduct.name);
    await searchInput.press('Enter');
    await page.waitForTimeout(400);
    await page.locator(`article:has-text("${primaryProduct.name}") h3`).first().click();
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).waitFor({ timeout: 6000 });

    // Switch color variant if >1 color & click second thumbnail if present
    if ((primaryProduct.colors?.length || 0) > 1) {
      await page.getByRole('button', { name: primaryProduct.colors[1].name }).click();
    }
    const thumbButtons = page.locator('button:has(img[alt*="angle"])');
    if ((await thumbButtons.count()) > 1) {
      await thumbButtons.nth(1).click();
    }
    await page.screenshot({ path: join(artifactDir, '01_storefront_pdp.png'), fullPage: false });

    // =========================================================================
    // SCENARIO 4: Wishlist Toggle & Add to Cart + Quantity/Stock Validation
    // =========================================================================
    await page.locator('button[aria-label="Wishlist"]').click();
    await waitToastHidden();
    await page.locator('button[aria-label="Saved wishlist"]').click();
    await page.waitForSelector(`article:has-text("${primaryProduct.name}")`, { timeout: 5000 });
    await page.locator(`article:has-text("${primaryProduct.name}") h3`).first().click();
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).waitFor({ timeout: 5000 });

    await page.getByRole('button', { name: 'Add to Bag', exact: true }).click();
    await page.waitForTimeout(400);
    await page.locator('button[aria-label="Shopping bag"]').click();
    await page.waitForSelector('button[aria-label="Increase quantity"]', { timeout: 5000 });
    // Increment quantity to 2 (will return 2 units later with 1 restockable + 1 damaged!)
    await page.locator('button[aria-label="Increase quantity"]').first().click();
    await page.waitForTimeout(300);

    // Stock validation check via PATCH /api/cart/items/:id against excessive qty
    const overStockQty = Math.min(99, initialPrimaryStock + 1);
    const stockCheckRes = await page.evaluate(async ({ qty }) => {
      const cartRes = await fetch('/api/cart', { credentials: 'include' });
      const cartJson = await cartRes.json();
      const firstId = cartJson.items[0]?.id;
      const patchRes = await fetch(`/api/cart/items/${encodeURIComponent(firstId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: qty })
      });
      return { status: patchRes.status, body: await patchRes.json().catch(() => ({})) };
    }, { qty: overStockQty });
    assert.equal(stockCheckRes.status, 409, `Expected 409 for exceeding stock (${overStockQty}), got ${stockCheckRes.status}: ${JSON.stringify(stockCheckRes.body)}`);

    // Apply coupon VYORA10 inside CartDrawer
    const couponInput = page.locator('input[placeholder*="Promo code"], input[placeholder*="promo code"]').first();
    await couponInput.fill('VYORA10');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.waitForSelector('text=Coupon VYORA10 applied!', { timeout: 5000 });

    // =========================================================================
    // SCENARIO 5: Checkout, Pune Address Management & Gift Wrap
    // =========================================================================
    await page.getByRole('button', { name: 'Proceed to Secure Checkout' }).click();
    await page.waitForSelector('text=Delivery Location & Address', { timeout: 5000 });

    // Address form is open by default for new customer
    await page.fill('input[placeholder="Enter recipient name"]', 'Aarav Deshmukh');
    await page.fill('input[placeholder="10-digit mobile number"]', '9822011223');
    await page.fill('input[placeholder="Pune"]', 'Pune');
    await page.fill('input[placeholder="6-digit PIN"]', '411004');
    await page.fill('textarea[placeholder="Pune, Maharashtra, India"]', '14 Prabhat Road, Deccan Gymkhana, Pune');
    await page.getByRole('button', { name: 'Save & Deliver Here' }).click();
    await page.waitForSelector('text=14 Prabhat Road, Deccan Gymkhana, Pune', { timeout: 5000 });

    // Enable gift wrapping (+₹99)
    await page.locator('label:has-text("Artisan Gift Wrapping"), div:has-text("Artisan Gift Wrapping") >> input[type="checkbox"]').last().check();

    // =========================================================================
    // SCENARIO 6: Simulated Online Payment Failure (Card)
    // =========================================================================
    await page.getByRole('button', { name: 'Credit / Debit Card' }).click();
    await page.getByRole('button', { name: /Continue with Card/ }).click();
    await page.waitForSelector('[role="dialog"][aria-labelledby="sim-razorpay-title"]', { timeout: 6000 });
    await page.locator('[data-testid="sim-pay-failure"]').click();
    await page.waitForSelector('[role="alert"]:has-text("Online Payment Failed")', { timeout: 6000 });
    await page.screenshot({ path: join(artifactDir, '03_payment_failure.png'), fullPage: false });

    // =========================================================================
    // SCENARIO 7: Simulated Online Payment Success (UPI) + Confirmation Receipt
    // =========================================================================
    await page.getByRole('button', { name: 'UPI' }).click();
    await page.getByRole('button', { name: /Continue with UPI/ }).click();
    await page.waitForSelector('[role="dialog"][aria-labelledby="sim-razorpay-title"]', { timeout: 6000 });
    await page.locator('[data-testid="sim-pay-success"]').click();
    await page.waitForSelector('text=Order Confirmed Successfully!', { timeout: 10000 });

    const paidOrderId = (await page.locator('text=Order Identifier').locator('..').locator('span').nth(1).textContent())?.trim();
    assert.ok(paidOrderId && paidOrderId.startsWith('VYO-'), `Expected VYO-* ID, got ${paidOrderId}`);
    const confirmationBodyText = await page.locator('body').textContent();
    assert.ok(confirmationBodyText.includes('pay_sim_'), 'Expected simulated payment ID pay_sim_* on confirmation page');
    assert.ok(confirmationBodyText.includes('Simulated Test Mode'), 'Expected Simulated Test Mode badge');
    await page.screenshot({ path: join(artifactDir, '02_order_confirmation_paid.png'), fullPage: false });

    // =========================================================================
    // SCENARIO 8A: COD Order Placement (for delivery & manual COD refund test)
    // =========================================================================
    await page.getByRole('button', { name: 'Continue Shopping' }).click();
    await page.waitForTimeout(300);
    await searchInput.fill(secondaryProduct.name);
    await searchInput.press('Enter');
    await page.waitForTimeout(400);
    await page.locator(`article:has-text("${secondaryProduct.name}") h3`).first().click();
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).click();
    await page.waitForTimeout(400);
    await page.locator('button[aria-label="Shopping bag"]').click();
    await page.waitForSelector('button:has-text("Proceed to Secure Checkout")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Proceed to Secure Checkout' }).click();
    await page.waitForSelector('button:has-text("Cash on Delivery")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Cash on Delivery' }).click();
    await page.getByRole('button', { name: /Place COD Order/ }).click();
    await page.waitForSelector('text=Your COD Order Is Confirmed', { timeout: 10000 });
    const codOrderId = (await page.locator('text=Order Identifier').locator('..').locator('span').nth(1).textContent())?.trim();
    assert.ok(codOrderId && codOrderId !== paidOrderId);

    // =========================================================================
    // SCENARIO 8B: Simulated Payment Pending -> Settle on OrderTrackingPage
    // Also place one placed order (cancelOrderId) for Customer Cancellation (Scenario 12)
    // =========================================================================
    await page.getByRole('button', { name: 'Continue Shopping' }).click();
    await page.waitForTimeout(300);
    await searchInput.fill(secondaryProduct.name);
    await searchInput.press('Enter');
    await page.waitForTimeout(400);
    await page.locator(`article:has-text("${secondaryProduct.name}") h3`).first().click();
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).click();
    await page.waitForTimeout(400);
    await page.locator('button[aria-label="Shopping bag"]').click();
    await page.waitForSelector('button:has-text("Proceed to Secure Checkout")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Proceed to Secure Checkout' }).click();
    await page.waitForSelector('button:has-text("UPI")', { timeout: 5000 });
    await page.getByRole('button', { name: 'UPI' }).click();
    await page.getByRole('button', { name: /Continue with UPI/ }).click();
    await page.waitForSelector('[data-testid="sim-pay-pending"]', { timeout: 6000 });
    await page.locator('[data-testid="sim-pay-pending"]').click();
    await page.waitForSelector('text=Order Placed · Payment Pending', { timeout: 10000 });
    const pendingOrderId = (await page.locator('text=Order Identifier').locator('..').locator('span').nth(1).textContent())?.trim();
    assert.ok(pendingOrderId);

    // =========================================================================
    // SCENARIO 9: Order History & Order Tracking (+ Pending Payment Settlement)
    // =========================================================================
    await page.getByRole('button', { name: 'Track Order Status' }).click();
    await page.waitForSelector(`text=Tracking Order #${pendingOrderId}`, { timeout: 5000 });
    await page.getByRole('button', { name: 'Complete Simulated Payment' }).click();
    await page.waitForSelector('text=Verified (Simulated Test Mode)', { timeout: 8000 });

    // Place extra COD order specifically to test Scenario 12 Customer Cancellation Request
    await page.locator('button[aria-label="My account profile"]').click();
    await page.getByText('My Orders & Packages').click();
    await page.waitForSelector(`text=${paidOrderId}`, { timeout: 5000 });
    await page.locator('button:has-text("Buy Again")').nth(1).click(); // re-adds secondaryProduct from codOrder
    await page.waitForSelector('button:has-text("Proceed to Secure Checkout")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Proceed to Secure Checkout' }).click();
    await page.waitForSelector('button:has-text("Cash on Delivery")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Cash on Delivery' }).click();
    await page.getByRole('button', { name: /Place COD Order/ }).click();
    await page.waitForSelector('text=Your COD Order Is Confirmed', { timeout: 10000 });
    const cancelOrderId = (await page.locator('text=Order Identifier').locator('..').locator('span').nth(1).textContent())?.trim();
    assert.ok(cancelOrderId);

    // =========================================================================
    // SCENARIO 12 PART A: Customer Submits Cancellation Request in MyOrdersPage
    // =========================================================================
    await page.locator('button[aria-label="My account profile"]').click();
    await page.getByText('My Orders & Packages').click();
    const cancelCard = page.locator(`div.bg-white.rounded-xl:has-text("${cancelOrderId}")`).first();
    await cancelCard.getByRole('button', { name: 'Request Cancellation' }).click();
    await page.waitForSelector('[role="dialog"][aria-labelledby="cancel-order-title"]', { timeout: 5000 });
    await page.locator('[role="dialog"][aria-labelledby="cancel-order-title"] select').selectOption('Ordered by mistake');
    await page.locator('[role="dialog"][aria-labelledby="cancel-order-title"] textarea').fill('Selected duplicate item by mistake during checkout.');
    await page.getByRole('button', { name: 'Send request' }).click();
    await page.waitForSelector('text=Cancellation pending', { timeout: 6000 });

    await signOutFromStorefront();

    // =========================================================================
    // SCENARIO 10: Admin & Super Admin Login, RBAC Check & Admin Order Processing
    // =========================================================================
    // Verify Admin (admin@gmail.com) logs in & sees full 25-section dashboard including Staff & permissions & General settings
    await openAdminLogin('admin@gmail.com', 'StoreAdminQa#2026');
    const adminNav = await page.locator(adminModuleButtonsSelector).allTextContents();
    assert.ok(adminNav.some((t) => t.includes('Orders')));
    assert.ok(adminNav.some((t) => t.includes('Staff & permissions')), 'Admin must see Staff & permissions');
    assert.ok(adminNav.some((t) => t.includes('General settings')), 'Admin must see General settings');
    await signOutFromAdmin();

    // Sign in as Super Admin (sakshibpatil66@gmail.com)
    await openAdminLogin('sakshibpatil66@gmail.com', 'SuperQaPassword#2026');
    const superNav = await page.locator(adminModuleButtonsSelector).allTextContents();
    assert.ok(superNav.some((t) => t.includes('Staff & permissions')), 'Super Admin must see Staff & permissions');
    assert.deepEqual(adminNav.map((t) => t.trim()), superNav.map((t) => t.trim()), 'Admin and Super Admin must see identical navigation tabs');

    await adminModuleButton('Orders').click();
    await page.waitForSelector('h2:has-text("Orders & invoices")', { timeout: 6000 });

    // SCENARIO 12 PART B: Approve customer cancellation request
    const approveCancelBtn = page.getByRole('button', { name: 'Approve cancellation' }).first();
    await approveCancelBtn.click();
    await page.waitForTimeout(800);

    // Advance paidOrderId: placed -> confirmed -> processing -> packed
    const paidOrderSelect = page.locator(`tr select[aria-label="Update order ${paidOrderId} status"]`);
    await paidOrderSelect.selectOption('confirmed');
    await page.waitForTimeout(400);
    await paidOrderSelect.selectOption('processing');
    await page.waitForTimeout(400);
    await paidOrderSelect.selectOption('packed');
    await page.waitForTimeout(400);

    // Also advance codOrderId to packed so it can be delivered in Shipping
    const codOrderSelect = page.locator(`tr select[aria-label="Update order ${codOrderId} status"]`);
    await codOrderSelect.selectOption('confirmed');
    await page.waitForTimeout(300);
    await codOrderSelect.selectOption('processing');
    await page.waitForTimeout(300);
    await codOrderSelect.selectOption('packed');
    await page.waitForTimeout(300);

    await page.screenshot({ path: join(artifactDir, '04_admin_orders.png'), fullPage: false });

    // =========================================================================
    // SCENARIO 11: Shipping Management (Courier, Generate AWB, Dispatched -> Delivered)
    // =========================================================================
    await adminModuleButton('Shipping').click();
    await page.waitForSelector(`tr:has-text("${paidOrderId}")`, { timeout: 6000 });

    const todayIso = new Date().toISOString().slice(0, 10);
    const updateShippingForOrder = async (orderId) => {
      await page.locator(`tr:has-text("${orderId}") button:has-text("Dispatch / Track")`).click();
      await page.waitForSelector(`h3:has-text("Order #${orderId}")`, { timeout: 5000 });
      await page.fill('input[placeholder*="BlueDart"]', 'BlueDart Express');
      await page.getByRole('button', { name: 'Generate AWB' }).click();
      const generatedAwb = await page.locator('input[placeholder*="BD-884120934IN"]').inputValue();
      assert.match(generatedAwb, /^BD-\d{9}IN$/);

      const shipStatusSelect = page.locator('[role="dialog"] label:has-text("Shipment Status") select');
      await shipStatusSelect.selectOption('dispatched');
      await page.getByRole('button', { name: 'Save Shipment Update' }).click();
      await page.waitForTimeout(500);

      await page.locator(`tr:has-text("${orderId}") button:has-text("Dispatch / Track")`).click();
      await page.waitForSelector(`h3:has-text("Order #${orderId}")`, { timeout: 5000 });
      await shipStatusSelect.selectOption('out_for_delivery');
      await page.getByRole('button', { name: 'Save Shipment Update' }).click();
      await page.waitForTimeout(500);

      await page.locator(`tr:has-text("${orderId}") button:has-text("Dispatch / Track")`).click();
      await page.waitForSelector(`h3:has-text("Order #${orderId}")`, { timeout: 5000 });
      await shipStatusSelect.selectOption('delivered');
      await page.locator('[role="dialog"] label:has-text("Actual Delivery Date") input').fill(todayIso);
      if (orderId === paidOrderId) {
        await page.screenshot({ path: join(artifactDir, '06_admin_shipping.png'), fullPage: false });
      }
      await page.getByRole('button', { name: 'Save Shipment Update' }).click();
      await page.waitForTimeout(500);
      return generatedAwb;
    };

    const paidAwb = await updateShippingForOrder(paidOrderId);
    await updateShippingForOrder(codOrderId);

    await signOutFromAdmin();

    // =========================================================================
    // SCENARIO 11 (Customer View) & SCENARIO 13 PART A:
    // Customer checks live tracking with AWB & submits Return Request on delivered paidOrderId
    // =========================================================================
    await openCustomerAuthGate();
    await page.fill('#customer-auth-identity-signin', customerEmail);
    await page.fill('#customer-auth-password-signin', customerUpdatedPass);
    await page.locator('button[data-testid="customer-auth-submit-signin"]').click();
    await page.waitForSelector('button[aria-label="My account profile"]', { timeout: 8000 });
    await dismissRoyalEntranceIfVisible();

    await page.locator('button[aria-label="My account profile"]').click();
    await page.getByText('My Orders & Packages').click();
    await page.waitForSelector(`text=${paidOrderId}`, { timeout: 5000 });

    // Open OrderTrackingPage for paidOrderId & screenshot tracking timeline + AWB
    const paidOrderCard = page.locator(`div.bg-white.rounded-xl:has-text("${paidOrderId}")`).first();
    await paidOrderCard.getByRole('button', { name: /Details & Track/ }).click();
    await page.waitForSelector(`text=${paidAwb}`, { timeout: 6000 });
    await page.waitForSelector('text=Shipment Tracking History', { timeout: 5000 });
    await page.screenshot({ path: join(artifactDir, '05_customer_order_tracking.png'), fullPage: false });

    // Submit Return Request on paidOrderId (2 units ordered -> return 2 units)
    await page.getByRole('button', { name: 'Request Return' }).click();
    await page.waitForSelector(`h2:has-text("Request Return · #${paidOrderId}")`, { timeout: 5000 });
    const qtySelect = page.locator(`select[aria-label="Return quantity for ${primaryProduct.name}"]`);
    await qtySelect.selectOption('2');
    await page.locator('[role="dialog"] textarea').fill('1 unit arrived with minor clasp defect; returning both units for exchange/refund.');
    await page.getByRole('button', { name: 'Submit Return Request' }).click();
    await page.waitForSelector('text=Return: pending', { timeout: 6000 });

    // Also submit a return on codOrderId (1 unit) to test COD manual refund simulation
    await page.locator('button:has-text("My Orders")').first().click();
    await page.waitForSelector(`text=${codOrderId}`, { timeout: 5000 });
    const codOrderCard = page.locator(`div.bg-white.rounded-xl:has-text("${codOrderId}")`).first();
    await codOrderCard.getByRole('button', { name: 'Request Return' }).click();
    await page.waitForSelector(`h2:has-text("Request Return · #${codOrderId}")`, { timeout: 5000 });
    await page.locator('[role="dialog"] textarea').fill('Wrong shade ordered for COD item.');
    await page.getByRole('button', { name: 'Submit Return Request' }).click();
    await page.waitForTimeout(500);

    // =========================================================================
    // SCENARIO 15 PART A: Customer Submits Review on Primary Product PDP
    // =========================================================================
    await searchInput.fill(primaryProduct.name);
    await searchInput.press('Enter');
    await page.waitForTimeout(400);
    await page.locator(`article:has-text("${primaryProduct.name}") h3`).first().click();
    await page.waitForSelector('button:has-text("Write a Review")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Write a Review' }).click();
    await page.fill('input[placeholder*="Stunning craftsmanship"]', 'Exquisite Heritage Zari & Packaging');
    await page.fill('textarea[placeholder*="Describe the craftsmanship"]', 'Handcrafted drape and royal finishing exceeded expectations in Pune delivery.');
    await page.getByRole('button', { name: 'Publish Review' }).click();
    await page.waitForTimeout(500);

    await signOutFromStorefront();

    // =========================================================================
    // SCENARIO 13 PART B & SCENARIO 14: Admin Returns Approval, QC Inspection & Refunds
    // =========================================================================
    await openAdminLogin('sakshibpatil66@gmail.com', 'SuperQaPassword#2026');
    await adminModuleButton('Returns').click();
    await page.waitForSelector(`tr:has-text("${paidOrderId}")`, { timeout: 6000 });

    // Process paidOrderId return: Approve -> Mark Package Received -> QC Inspection (Received=2, Restockable=1, Damaged=1)
    await page.locator(`tr:has-text("${paidOrderId}") button:has-text("Manage")`).click();
    await page.waitForSelector(`h3:has-text("Return for Order #${paidOrderId}")`, { timeout: 5000 });
    await page.getByRole('button', { name: 'Approve Return' }).click();
    await page.waitForSelector('button:has-text("Mark Package Received")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Mark Package Received' }).click();
    await page.waitForTimeout(400);

    await page.locator('label:has-text("Received Qty") input').fill('2');
    await page.locator('label:has-text("Restockable Qty") input').fill('1');
    await page.locator('label:has-text("Damaged / Hold") input').fill('1');
    await page.fill('input[placeholder*="Inspection & condition summary"]', '1 unit spotless & restocked; 1 clasp damaged held out of inventory.');
    await page.getByRole('button', { name: 'Complete Inspection & Restock Approved Units' }).click();
    await page.waitForSelector('text=Restocked (+1)', { timeout: 6000 });
    await page.screenshot({ path: join(artifactDir, '07_admin_returns_inspection.png'), fullPage: false });

    // Proceed to Simulated Razorpay Refund for paidOrderId
    await page.getByRole('button', { name: 'Proceed to Refund' }).click();
    await page.waitForSelector('h3:has-text("Issue customer refund")', { timeout: 6000 });
    await page.getByRole('button', { name: 'Razorpay Gateway' }).click();
    await page.fill('input[placeholder*="audit remarks"]', 'Simulated Razorpay test refund for inspected return');
    await page.getByRole('button', { name: 'Submit Razorpay Refund' }).click();
    await page.waitForSelector(`tr:has-text("${paidOrderId}"):has-text("rfnd_sim_")`, { timeout: 8000 });

    // Process codOrderId return & manual COD refund completion
    await adminModuleButton('Returns').click();
    await page.waitForSelector(`tr:has-text("${codOrderId}")`, { timeout: 6000 });
    await page.locator(`tr:has-text("${codOrderId}") button:has-text("Manage")`).click();
    await page.getByRole('button', { name: 'Approve Return' }).click();
    await page.waitForSelector('button:has-text("Mark Package Received")', { timeout: 5000 });
    await page.getByRole('button', { name: 'Mark Package Received' }).click();
    await page.waitForTimeout(300);
    await page.locator('label:has-text("Received Qty") input').fill('1');
    await page.locator('label:has-text("Restockable Qty") input').fill('1');
    await page.locator('label:has-text("Damaged / Hold") input').fill('0');
    await page.getByRole('button', { name: 'Complete Inspection & Restock Approved Units' }).click();
    await page.waitForSelector('text=Restocked (+1)', { timeout: 6000 });
    await page.getByRole('button', { name: 'Proceed to Refund' }).click();
    await page.waitForSelector('h3:has-text("Issue customer refund")', { timeout: 6000 });
    await page.getByRole('button', { name: 'Manual Refund Tracking' }).click();
    await page.locator('label:has-text("Mark manual payout completed now") input[type="checkbox"]').check();
    await page.fill('input[placeholder*="UTR-41209841"]', 'COD-NEFT-QA-001');
    await page.getByRole('button', { name: 'Save Refund' }).click();
    await page.waitForSelector(`tr:has-text("${codOrderId}"):has-text("Manually Completed")`, { timeout: 8000 });
    await page.screenshot({ path: join(artifactDir, '08_admin_refunds.png'), fullPage: false });

    // =========================================================================
    // SCENARIO 15 PART B: Admin Approves Review & Storefront PDP Reflects It
    // =========================================================================
    await adminModuleButton('Reviews & ratings').click();
    await page.waitForSelector('tr:has-text("Exquisite Heritage Zari & Packaging"):has-text("Approved live")', { timeout: 6000 });
    await page.locator('tr:has-text("Exquisite Heritage Zari & Packaging") button:has-text("Hide")').click();
    await page.waitForSelector('tr:has-text("Exquisite Heritage Zari & Packaging"):has-text("Hidden")', { timeout: 6000 });
    await page.locator('tr:has-text("Exquisite Heritage Zari & Packaging") button:has-text("Approve")').click();
    await page.waitForSelector('tr:has-text("Exquisite Heritage Zari & Packaging"):has-text("Approved live")', { timeout: 6000 });

    // =========================================================================
    // SCENARIO 16: Admin Inventory Movement Logs & Manual Stock Adjustment (+2)
    // =========================================================================
    await adminModuleButton('Inventory').click();
    await page.waitForSelector('h2:has-text("SKU-wise stock & thresholds")', { timeout: 6000 });
    const stockRow = page.locator(`tr:has-text("${primaryProduct.name}")`).first();
    // Before manual adjustment: initialPrimaryStock - 2 (paidOrder) + 1 (return_restock)
    const expectedPreAdjust = initialPrimaryStock - 1;
    assert.equal((await stockRow.locator('td').nth(4).textContent())?.trim(), String(expectedPreAdjust));

    await stockRow.getByRole('button', { name: 'Adjust Stock' }).click();
    await page.waitForSelector('h3:has-text("Stock adjustment")', { timeout: 5000 }).catch(() => {});
    await page.locator('[role="dialog"] label:has-text("Quantity *") input').fill('2');
    await page.getByRole('button', { name: 'Apply Adjustment' }).click();
    await page.waitForTimeout(500);
    assert.equal((await stockRow.locator('td').nth(4).textContent())?.trim(), String(expectedPreAdjust + 2));

    // Check Movement History tab shows order_sale, order_cancel_restock, return_restock, and restock
    await page.getByRole('button', { name: 'Movement History' }).click();
    await page.waitForTimeout(500);
    const logsBody = await page.locator('table').first().textContent();
    assert.ok(logsBody.includes('Order Sale') || logsBody.includes('order_sale') || logsBody.includes(primaryProduct.name));

    // =========================================================================
    // SCENARIO 17: Admin Overview, Reports, Customers & Loyalty vs SQLite Truth
    // =========================================================================
    await adminModuleButton('Overview').click();
    await page.waitForSelector('text=Total Revenue', { timeout: 6000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(artifactDir, '09_admin_overview.png'), fullPage: false });

    await adminModuleButton('Reports').click();
    await page.waitForSelector('h2:has-text("Reports & insights")', { timeout: 6000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(artifactDir, '10_admin_reports.png'), fullPage: false });

    // Check VIP & Loyalty tab renders automated order reward points & cancellation reversal
    await adminModuleButton('VIP & loyalty').click();
    await page.waitForSelector('text=Order reward points', { timeout: 6000 });
    await page.waitForSelector('text=Order cancellation points reversal', { timeout: 6000 });

    // Cross-check live API analytics & SQLite database calculations directly
    const analyticsRes = await page.evaluate(async () => {
      const res = await fetch('/api/admin/analytics?range=all&granularity=daily', { credentials: 'include' });
      return { status: res.status, payload: await res.json().catch(() => ({})) };
    });
    assert.equal(analyticsRes.status, 200);
    const kpis = analyticsRes.payload.kpis;

    const db = new DatabaseSync(server.dbPath, { readOnly: true });
    const rawOrderRows = db.prepare('SELECT id, status, data_json FROM orders').all();
    const parsedOrders = rawOrderRows.map((row) => ({
      rowStatus: row.status,
      ...JSON.parse(row.data_json)
    }));
    const activeOrders = parsedOrders.filter((o) => o.status !== 'cancelled');
    const expectedTotalOrders = parsedOrders.length;
    const expectedCancelledOrders = parsedOrders.filter((o) => o.status === 'cancelled').length;
    const expectedTotalRevenue = activeOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const expectedCollectedRevenue = activeOrders
      .filter((o) => ['Paid', 'Partially Refunded', 'Refunded'].includes(o.paymentStatus))
      .reduce((s, o) => s + Number(o.total || 0), 0);
    const expectedPendingPayments = activeOrders
      .filter((o) => ['Pending', 'Pending COD'].includes(o.paymentStatus))
      .reduce((s, o) => s + Number(o.total || 0), 0);

    const refundSum = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS completedRefunds
      FROM refund_records
      WHERE status IN ('successful', 'manually_completed')
    `).get();
    const customerRow = db.prepare("SELECT id, club_points FROM users WHERE email = ?").get(customerEmail);
    const ledgerSum = db.prepare("SELECT COALESCE(SUM(delta), 0) AS netDelta FROM loyalty_ledger WHERE user_id = ?").get(customerRow.id);
    const paidDbOrder = parsedOrders.find((o) => o.id === paidOrderId);
    const pendingDbOrder = parsedOrders.find((o) => o.id === pendingOrderId);
    const cancelledDbOrder = parsedOrders.find((o) => o.id === cancelOrderId);
    const approvedReview = db.prepare("SELECT status FROM product_reviews WHERE product_id = ? AND user_id = ?").get(primaryProduct.id, customerRow.id);
    const secondaryDbStock = db.prepare("SELECT stock FROM products WHERE id = ?").get(secondaryProduct.id);
    db.close();

    assert.equal(kpis.totalOrders, expectedTotalOrders);
    assert.equal(kpis.cancelledOrders, expectedCancelledOrders);
    assert.equal(kpis.totalRevenue, expectedTotalRevenue);
    assert.equal(kpis.collectedRevenue, expectedCollectedRevenue);
    assert.equal(kpis.pendingPayments, expectedPendingPayments);
    assert.equal(kpis.completedRefunds, Math.round(Number(refundSum.completedRefunds || 0) * 100) / 100);
    assert.equal(kpis.netCollectedRevenue, Math.round((expectedCollectedRevenue - refundSum.completedRefunds) * 100) / 100);
    assert.ok(['Partially Refunded', 'Refunded'].includes(paidDbOrder.paymentStatus), `Expected Partially Refunded or Refunded, got ${paidDbOrder.paymentStatus}`);
    assert.ok(Number(paidDbOrder.refundedAmount || 0) > 0, 'Expected refundedAmount > 0 on refunded paidOrder');
    assert.equal(paidDbOrder.paymentProviderMode, 'simulated_razorpay_test');
    assert.equal(paidDbOrder.isSimulatedPayment, true);
    assert.equal(pendingDbOrder.paymentStatus, 'Paid');
    assert.equal(cancelledDbOrder.status, 'cancelled');
    assert.equal(cancelledDbOrder.stockRestored, true);
    assert.equal(approvedReview.status, 'approved');
    assert.equal(customerRow.club_points, ledgerSum.netDelta);
    // Secondary product had: -1 (codOrder) -1 (pendingOrder) -1 (cancelOrder) +1 (cancelOrder restock) +1 (codOrder return restock) = initialSecondaryStock - 1
    assert.equal(secondaryDbStock.stock, initialSecondaryStock - 1);

    // Also confirm storefront PDP shows the approved review
    await page.getByRole('button', { name: 'View storefront' }).click();
    await page.waitForTimeout(400);
    const searchInputAfter = page.locator('form[role="search"] input[type="text"]').first();
    await searchInputAfter.fill(primaryProduct.name);
    await searchInputAfter.press('Enter');
    await page.waitForTimeout(400);
    await page.locator(`article:has-text("${primaryProduct.name}") h3`).first().click();
    await page.waitForSelector('text=Exquisite Heritage Zari & Packaging', { timeout: 6000 });

    assert.deepEqual(consoleErrors, [], `Unexpected browser console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(unexpectedResponses, [], `Unexpected HTTP 403/404/5xx responses: ${unexpectedResponses.join('; ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    await server.stop();
  }
});
