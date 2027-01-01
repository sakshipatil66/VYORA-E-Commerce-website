# VYORA — Master Release Checklist

Single repository-specific execution checklist for staging completion, final QA, and launch readiness. **Target staging ONLY.**

---

## 1. Render & PostgreSQL 16 Staging

- [ ] **Separate PostgreSQL 16 staging DB** created (Neon branch `vyora-staging` or Render PG16 `vyora-staging-db`) — confirm host/DB name is **NOT** production.
- [ ] **Pre-migration backup/snapshot** created and identifier + UTC timestamp logged.
- [ ] **Render staging Web Service** configured per `render.yaml` (no duplicate service):
  - Repo: `sakshipatil66/VYORA-E-Commerce-website` (staging branch)
  - Root directory: `.` | Runtime: `node` (`NODE_VERSION="22"`) | Plan: `free` (or owner-selected staging plan)
  - Build command: `npm install && npm run build`
  - Start command: `npm run start`
  - Health-check path: `/api/health`
- [ ] **Secure environment variables** set in Render staging dashboard (values never committed/shared):
  - `NODE_ENV=production`, `NODE_VERSION=22`
  - `DATABASE_URL` = staging PG16 URI (`DATABASE_SSL_MODE=require`)
  - `VYORA_DEMO_MODE=1`, `VYORA_AUTO_SEED_DEMO=0`, `RAZORPAY_MODE=test`
  - `SESSION_COOKIE_SAMESITE=lax`
  - `APP_URL=https://<render-staging-host>`
  - `ALLOWED_ORIGINS=https://<netlify-staging-site>.netlify.app,https://<render-staging-host>` (exact HTTPS origins, no `*`)
  - `VYORA_PROXY_SECRET` = 32+ char random secret (must **exactly match** Netlify `VYORA_PROXY_SECRET`)
  - `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`
  - `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `DEMO_CUSTOMER_PASSWORD`, `ADMIN_SETUP_TOKEN` (staging-only values)
  - `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `BREVO_FROM` (verified sender)
  - Keep `NOTIFICATION_WORKER_ENABLED=false` initially during manual verification
- [ ] **Netlify staging site** configured per `netlify.toml` (`npm run build`, publish `dist`, functions `netlify/functions`, `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`, matching `VYORA_PROXY_SECRET`, upstream backend URL pointed to staging Render host).
- [ ] **SSL connectivity verified** (`DATABASE_SSL_MODE=require`; TLS handshake succeeds).
- [ ] **Health endpoint verified:** `GET https://<render-staging-host>/api/health` → HTTP `200`, `status: "ok"`, `demoMode: true`, `database.provider: "postgres"`, `database.status: "connected"`, `tableCount: 33` (after migration).
- [ ] **Netlify proxy check:** `GET https://<netlify-staging-site>.netlify.app/api/health` → HTTP `200` (proves `x-vyora-proxy-secret` + `ALLOWED_ORIGINS` match, within 25s `PROXY_TIMEOUT_MS`).

---

## 2. Migration Review, Dry-Run, Apply & Recovery

Expected migrations in `src/db/schema-postgres.ts` (SHA-256 via `computeMigrationChecksum`, **33** core tables in `VYORA_CORE_TABLES`):

| Version | Statements | Expected SHA-256 |
| --- | ---: | --- |
| `001_initial_vyora_schema` | 105 | `349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885` |
| `002_newsletter_subscribers` | 3 | `033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751` |
| `003_notification_retry_worker` | 6 | `fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568` |
| `004_password_reset_otp_lockout` | 2 | `7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f` |
| `005_whatsapp_consent_and_webhook_index` | 4 | `37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee` |

- [ ] Verify target DB identity (`DATABASE_URL` points to staging DB only; never production).
- [ ] Run read-only check: `npm run db:health` (confirm `readOnlyStats.blockedWriteAttempts: 0`, inspect any missing tables/migrations).
- [ ] Run safe dry-run (default mode, `mutationsPerformed: false`): `npm run db:init` (or `npm run db:init -- --dry-run`).
- [ ] Review `plannedMigrations` against the 5 checksums above (`mismatchedMigrations: []`).
- [ ] Owner approves & runs **on staging only**: `npm run db:init -- --confirm` *(append `--seed-catalog` only if staging should load default catalog; do not overwrite existing data)*.
- [ ] Re-run `npm run db:health` → expect `ok: true`, `dialect: "postgres"`, `tableCount: 33`, `migrationsValid: true`, `integrityValid: true`, `integrityIssues: []`.
- [ ] Take post-migration staging backup/snapshot.
- [ ] **Restore verification:** Restore backup into a **separate isolated recovery DB** (never staging or production) and run `npm run db:health` against that recovery DB → expect `ok: true`, `tableCount: 33`, zero orphan rows.

---

## 3. External Integration Completion

### WhatsApp (Click-to-Chat Only — No Cloud API)
- [ ] Number preserved: `917507559161` (`VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`, build-time in Netlify).
- [ ] Confirm **no** WhatsApp Cloud API tokens are configured (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, etc. remain unset).
- [ ] Verify floating button, Footer **WhatsApp Concierge**, and Contact **Chat on WhatsApp** open `https://wa.me/917507559161?text=...` in desktop (`1440×900`) and mobile (`390×844`) with no "not configured yet" fallback and no UI overlap.

### Razorpay (TEST Mode Only)
- [ ] `RAZORPAY_MODE=test` and key starts with `rzp_test_` (never `rzp_live_`).
- [ ] Order creation returns a valid Razorpay test order ID.
- [ ] **Successful** sandbox payment completes → synchronous server-side HMAC-SHA256 (`${razorpayOrderId}|${razorpayPaymentId}`) succeeds → order/payment saved in PG16.
- [ ] **Failed** sandbox payment handled cleanly → order is **not** marked paid.
- [ ] Webhook URL set to `https://<render-staging-host>/api/webhooks/razorpay` with `RAZORPAY_WEBHOOK_SECRET`.
- [ ] Unsigned webhook POST → HTTP `400`; bad `x-razorpay-signature` → HTTP `401`.
- [ ] Verified webhook events match `server.ts`: **`refund.created`**, **`refund.processed`**, **`refund.failed`** (trigger test refund & confirm HTTP `200` + idempotent status update; other events safely return `200 { received: true, ignored: true }`).

### Brevo (Free-Tier HTTPS v3 API)
- [ ] `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and `BREVO_FROM` set server-side only (never `VITE_`).
- [ ] Sender email/domain verified in Brevo dashboard.
- [ ] Authorized test order confirmation email sent & received (record UTC timestamp, sender, subject, branding).
- [ ] Authorized order status update email sent & received.
- [ ] Confirm Render logs show zero API key leaks (redacted by `scrubBrevoSecret`).

---

## 4. Complete 15-Step Staging Customer & Admin Journey

Use staging accounts and test records only.

- [ ] 1. **Storefront** (`home`) loads cleanly with cinematic hero, animations, and zero console/network errors.
- [ ] 2. **Product browsing** (`shop`, category shelves) displays cards, prices, and images properly.
- [ ] 3. **Product details** (`pdp`) shows gallery, pricing, variants/details, and add-to-cart action.
- [ ] 4. **Search and filters** (`search` + category/sort filters) return accurate matches.
- [ ] 5. **Cart** add/update quantity/remove persists and calculates totals accurately.
- [ ] 6. **Address entry** validates fields and accepts valid staging shipping details.
- [ ] 7. **Checkout** (`checkout`) summarizes items, totals, and initializes Razorpay TEST cleanly.
- [ ] 8. **Razorpay TEST payment** completes (plus 1 failed test payment confirmed rejected).
- [ ] 9. **Order creation** redirects to `order_confirmation`, persists in PG16, visible in `my_orders` and `order_tracking`.
- [ ] 10. **Confirmation email** delivered via Brevo to authorized test inbox.
- [ ] 11. **Order status update** triggered in Admin → reflected in customer `order_tracking` and status email delivered.
- [ ] 12. **WhatsApp Click-to-Chat** opens `https://wa.me/917507559161?text=...` properly.
- [ ] 13. **Admin login** (`admin_login`) authenticates securely (unauthenticated `/api/admin/*` returns `401`).
- [ ] 14. **Admin order management** (`admin` → `orders`, `shipping`, `returns`, `refunds`) updates staging order cleanly.
- [ ] 15. **Customer support flow** (`contact` inquiry form, `faq`, `shipping`, `returns`, `privacy`, `terms`) submits and appears in Admin `contact` inquiries.

---

## 5. Final Website Quality Audit (Preserve Existing Design)

Do **not** redesign or remove working features or cinematic UI enhancements.

- [ ] **All routes:** `home`, `about`, `offers`, `shop`, `search`, `wishlist`, `pdp`, `checkout`, `my_orders`, `order_tracking`, `order_confirmation`, `profile`, `login_selection`, `login`, `contact`, `faq`, `shipping`, `returns`, `privacy`, `terms`, `admin_login`, `admin`.
- [ ] **Responsive layouts:** `390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900` — zero horizontal overflow or clipping.
- [ ] **Product images:** All load (`naturalWidth > 0`), crisp aspect ratios, zero broken URLs.
- [ ] **Hero slider & animations:** Smooth transitions, scroll progress bar, cinematic intro/transitions respect reduced-motion and don't block controls.
- [ ] **Navigation:** Header links, dropdowns, search trigger, footer links, announcement bar, mobile menu.
- [ ] **Cart, checkout & admin:** Core commerce flows and admin modules (`overview`, `reports`, `operations`, `activity`, `notifications`, `settings`, `products`, `catalogueQuality`, `inventory`, `orders`, `shipping`, `returns`, `refunds`, `customers`, `reviews`, `categories`, `coupons`, `content`, `media`, `siteContent`, `contact`, `loyalty`) render accurately without leaking admin data publicly.
- [ ] **Accessibility:** Keyboard focus, button/link labels, form labels, readable contrast.
- [ ] **SEO:** Accurate `<title>`, meta description, OpenGraph tags, semantic headings.
- [ ] **Security:** CSP/HSTS/`X-Content-Type-Options`/`X-Frame-Options`/`Referrer-Policy` headers active; unauth protected routes return `401`; path traversal blocked; zero server secrets in `dist/`.
- [ ] **Performance:** Healthy initial load, bundle size, and API response latency (well under 25s Netlify proxy timeout).
- [ ] **Console & network:** Zero uncaught JS errors, zero failed `4xx`/`5xx` requests on normal navigation.
