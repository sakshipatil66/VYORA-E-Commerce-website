# VYORA — Phase 89 Executed Test Results

All results below reflect commands **actually executed** during Phase 89 on 2027-01-01 (Node.js `v22.24.0`, npm `10.9.9`).

## 1. Build, Type Checking & Dependency Audits

| Command | Exit | Result |
| --- | --- | --- |
| `npm run lint` (`tsc --noEmit`) | `0` | **`PASS`** (0 errors) |
| ESLint check | N/A | Not configured in repository (no `.eslintrc*` / `eslint.config.*` or script) |
| `npm run build` (`vite build`) | `0` | **`PASS`** (`✓ built in 3.08s`; `three-vendor` `740.59 kB` / `186.42 kB` gzip warning) |
| `VITE_WHATSAPP_BUSINESS_NUMBER=+917507559161 npx vite build --outDir /tmp/vyora-wa-dist --emptyOutDir` | `0` | **`PASS`** (`917507559161` emitted in JS bundle; `ZERO_SERVER_SECRETS_IN_DIST`; temp dir removed) |
| `npm audit --json` | `0` | **`PASS`** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0`) |
| `npm audit --omit=dev --json` | `0` | **`PASS`** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0`) |
| Live & temp `dist/` secret scan | `0` | **`PASS`** (`ZERO_SERVER_SECRETS_IN_LIVE_DIST`, `ZERO_SERVER_SECRETS_IN_DIST`) |

## 2. Unit, Provider, Security & Integration Test Suites

Note: `package.json` has no generic `npm test` script. Every configured script and standalone suite was executed explicitly.

| Suite / Command | Result | Notes |
| --- | --- | --- |
| `brevo-provider`, `resend-provider`, `model3d-persistence`, `historical-catalog-sync`, `stage3-historical-sync`, `phase1-regression`, `notification-worker-safety`, `stage3-preflight-diagnostic`, `phase53-startup-safety`, `login-selection-gate` (10 suites) | **`40/40 PASS`** | `85.58s` |
| `node --import tsx --test tests/postgres-readonly-validator.integration.test.mjs` | **`6/6 PASS`** | Requires `--import tsx` due to extensionless TS import in `src/db/schema-sqlite.ts` |
| `npm run test:demo` (`demo-postgres-setup.integration.test.mjs`) | **`6/6 PASS`** | Sequential run (`61.84s`; initial parallel run hit an 8s Playwright CPU-contention timeout) |
| `npm run test:security` (`security-hardening.integration.test.mjs`) | **`13/13 PASS`** | `54.64s` |
| `npm run test:returns` (`returns-refunds.integration.test.mjs`) | **`2/2 PASS`** | `11.93s` |
| `node --test tests/whatsapp-integration.test.mjs` | **`9/9 PASS`** | `8.59s` |
| `node --test tests/notifications-orders-inquiries.integration.test.mjs` | **`8/8 PASS`** | `28.34s` |
| `node --test tests/genuine-demo-financial-separation.integration.test.mjs` | **`2/2 PASS`** | `10.43s` |
| `npm run test:dashboard` (`dashboard-visibility-rbac.integration.test.mjs`) | **`1/1 PASS`** | Sequential run (`57.34s`) |
| `node --test tests/admin-auth-setup.integration.test.mjs` | **`2/2 PASS`** | Sequential run (`19.05s`) |
| `npm run test:pg16` (`postgres16-runtime.integration.test.mjs`) | **`6/14 PASS`, `1` preflight `FAIL`, `7 SKIP`** | **`BLOCKED`** — `VYORA_TEST_POSTGRES=1` and loopback PG16 `vyora_qa_*` DB unavailable |

## 3. SQLite Read-Only Integrity & Live API Boundary Probes

- **SQLite (`data/isolated-test/vyora-preview.sqlite`, read-only):** `33` tables, `integrity_check = ok`, `0` foreign key violations.
  - Row counts: `products: 112`, `categories: 12`, `orders: 14`, `users: 9`, `coupons: 6`, `product_reviews: 13`, `cms_settings: 3`, `home_banners: 5`, `media_assets: 4`, `newsletter_subscribers: 6`.
- **Live API probes (`http://127.0.0.1:3000/api`):**
  - Public `200`: `GET /health`, `/products`, `/categories`, `/content/settings`
  - Unauthenticated `401`: `GET /auth/me`, `/admin/overview`, `/admin/products`, `/admin/orders`, `/admin/customers`, `/admin/audit-logs`, `/admin/notification-settings`, `/admin/diagnostics/stage3-preflight`, `/orders`, `/cart`, `/wishlist`
  - Traversal `401`: `GET /api/public/../admin/overview`, `GET /api/public/%2e%2e/admin/overview`
  - Webhooks: `POST /webhooks/razorpay` → **`503`** (fail-closed), `POST /webhooks/whatsapp` → **`401`** (fail-closed)
  - Non-existent route: `GET /api/profile` → `404` (profile uses `/api/auth/me` and `/api/account/*`)

## 4. Playwright Chromium Responsive & E2E QA

- **Homepage (5 viewports):** `1440×900`, `1366×768`, `768×1024`, `390×844`, `375×812` — **0 horizontal overflow**, **0 broken images** (`278` initial desktop, `588` after scroll/carousel render).
- **Catalogue:** `477` images, `0` broken, `0` overflow.
- **PDP, Bag & Checkout:** Verified real server-side price math (`Varanasi Raw Silk Zari Embroidered Sherwani Set`, `₹19,999 × 2 = ₹39,998`, Retail Savings `-₹18,000`, `FREE` delivery).
- **Reduced motion:** `prefers-reduced-motion: reduce` verified `true`.
- **WhatsApp floating button:** Visible on desktop and mobile.
- **Network failures:** `[]` (1 expected unauthenticated `401` console log from initial `/api/auth/me` check before signup).
