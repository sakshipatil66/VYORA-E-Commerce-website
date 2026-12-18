# VYORA

## Local development

Use Node.js 22.5 or newer (the API uses Node's built-in SQLite module). First-time setup is `npm install`; start the full application with `npm run dev`. The `.env` file is optional for local startup.

For online checkout, create `.env` in the project root (next to `server.ts`) from `.env.example`, then set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` using **Test Mode** API credentials from the Razorpay Dashboard. In PowerShell, run `Copy-Item .env.example .env`, edit the two Razorpay values, then restart `npm run dev`. The server loads this file from its own project directory even when started from another working directory; existing process environment variables take precedence. The server only accepts test key IDs (`rzp_test_...`); the secret stays server-side and must never be added to frontend variables. With credentials absent or invalid, online payment initiation reports the specific setup problem and does not create an order. Razorpay-hosted checkout presents the instruments enabled for the merchant account and supported by the customer’s device, including eligible UPI apps (such as Google Pay, PhonePe, or Paytm), UPI intent/QR, cards, banks, and wallets. VYORA does not store payment credentials. COD does not require gateway credentials.

Set `ADMIN_EMAIL` in `.env` if an account registered with that email should receive administrator access.

The CMS is available at `/admin` (for example, `http://localhost:3000/admin`). Set `ADMIN_EMAIL` in the project `.env`, restart the API, then create an account using that exact email address or sign in to its existing account. On API startup, the configured account is promoted to the administrator role; all CMS API operations also verify the authenticated server-side session and role. Do not expose `ADMIN_EMAIL`-related credentials or session cookies in frontend configuration.

The admin workspace includes live sales, customer, order and stock metrics; product, inventory, order-status, category and coupon management; a Story Builder; a Content Manager; and a centralized Media Library. The Media Library accepts JPG, PNG, WebP, and AVIF images up to 10 MB each, stores the image bytes and metadata in the existing SQLite database, and serves stable `/api/media/:id` URLs. Product image uploads remain stored with their product records in SQLite.

Start the local application from this project directory:

```text
npm run dev
```

`npm run dev` runs Express with Vite's development middleware mounted in the same server, at `http://localhost:3000` by default. API and frontend requests therefore share one origin; this command does not start separate API and frontend processes or use a Vite `/api` proxy. Set `PORT` or `API_PORT` to change the local server port. The API creates `data/vyora.sqlite` on first startup and seeds missing catalog and coupon data. Keep the `data` directory backed up for persistent store data. No separate API command or `.env` copy is needed to start local COD checkout.

Run `npm run lint` and `npm run build` to validate the frontend and TypeScript sources.

Online payments create an order only after the server verifies the Razorpay signature and confirms the payment is captured. Failed or unverified payments are not marked as paid.

Order records, payment state, and fulfillment status are stored in SQLite. Customers can refresh their order list and individual order progress from the server. Admin accounts (configured through `ADMIN_EMAIL`) can view orders and update fulfillment status. Courier-location tracking and transactional email are not integrated; the order timeline shows only store-managed status, and no email is sent.

## Netlify deployment

Netlify serves the Vite frontend and forwards `/api/*` through the `netlify/functions/api.mjs` proxy. The production proxy defaults to `https://vyora-api-b2xc.onrender.com`; set the Netlify runtime environment variable `VYORA_API_URL` to another HTTPS API origin only if the Render service URL changes. Do not add `/api` to that origin. The proxy forwards API requests and session cookies, so frontend calls remain same-origin and do not require browser CORS access to Render. Do not put backend credentials in `VITE_*` variables.

The Express service listens on `0.0.0.0` and uses the hosting platform's `PORT` value, falling back to `API_PORT` or `3000` for local development. For Render, use Node.js 22.5 or newer because the API depends on the built-in `node:sqlite` module. Attach a persistent Render disk and set `DATABASE_PATH` to a file on that disk so database records and Media Library image bytes survive service restarts or redeployments; the default filesystem may be ephemeral. Media assets share the SQLite database and disk lifecycle, so production uploads should only be enabled after the persistent disk is attached.

## Database persistence & isolated QA testing

- **Local development:** Without `DATABASE_PATH`, `server.ts` stores data in `data/vyora.sqlite` (anchored to the server project directory). Set `DATABASE_PATH` in `.env` to point to a persistent disk path in production.
- **Ephemeral cloud containers (e.g. AI Studio Preview):** Container overlay filesystems are wiped when a container sleeps or resets. Use isolated QA mode for preview testing so QA records never mix with real store data:
  ```bash
  VYORA_TEST_MODE=1 RAZORPAY_MODE=test DATABASE_PATH="$PWD/data/isolated-test/vyora-demo-qa.sqlite" npm run dev
  VYORA_TEST_MODE=1 DATABASE_PATH="$PWD/data/isolated-test/vyora-demo-qa.sqlite" node scripts/seed-isolated-qa.mjs
  ```
- **Promoting a local administrator:** Register an account via Sign In → Create an account, then promote it locally with:
  ```bash
  node make-admin.mjs your-email@example.com
  ```
- **PostgreSQL & SQLite dual-dialect persistence:** `server.ts` uses an async `DbClient` adapter (`src/db/postgres-adapter.ts` via `pg` when `DATABASE_URL` is configured, and `src/db/sqlite-adapter.ts` via `node:sqlite` otherwise) across all `33` core tables and `4` ordered PostgreSQL migrations (`001_initial_vyora_schema` through `004_password_reset_otp_lockout`). Before deploying OTP attempt-lockout updates against an existing PostgreSQL/Neon database, ensure Migration `004_password_reset_otp_lockout` (`ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0; ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS locked_at TEXT;`) is applied via `npm run db:init` or API startup (`ensurePostgresSchema`). Live Neon/PostgreSQL runtime verification is not executed in offline local QA; see `docs/PRODUCTION-DATABASE-PERSISTENCE-AUDIT.md` and `ORDER-LIFECYCLE-SETUP.md`.
- **Template capability dependency note:** `@google/genai` (in `package.json`) and `GEMINI_API_KEY` (in `.env.example`) are not imported or used by VYORA runtime code and are retained solely for platform capability metadata parity (`metadata.json`).

## Verification commands

```bash
npm ci
npm run lint
npm run build
npm audit --omit=dev
npm run test:security
npm run test:returns
npm run test:dashboard
npm run test:demo
```

