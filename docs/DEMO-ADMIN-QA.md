# VYORA Demo Admin (QA only)

The demo administrator is seeded automatically when the server starts with `VYORA_TEST_MODE=1` and a valid `DATABASE_PATH` inside `data/isolated-test/`. The server refuses test mode against the production database path. The seed is idempotent and leaves any existing account with this email untouched.

Use only a disposable isolated QA database. The credentials below must never be configured in production or placed on the public storefront.

Example PowerShell launch from the project folder:

```powershell
$env:NODE_ENV = 'test'
$env:VYORA_TEST_MODE = '1'
$env:DATABASE_PATH = (Join-Path (Get-Location) 'data/isolated-test/vyora-demo-qa.sqlite')
npm run dev
```

Stop the server after review. This creates or reuses only `data/isolated-test/vyora-demo-qa.sqlite`; test mode refuses a database outside that isolated folder. No production checkout, real Razorpay request, or outbound notification provider is needed for demo admin access.

- Email: `demo.admin@vyora.local`
- Password: `VyoraDemo@2026`
- Role: `admin` / `super_admin`
- Display label: `DEMO / QA`

Start the project in the isolated test mode described above, then sign in through the existing admin sign-in flow. This account receives the normal super-admin permissions for the isolated database only. Its data and sessions are stored solely in the selected QA database. Do not point `DATABASE_PATH` at `data/vyora.sqlite`.
