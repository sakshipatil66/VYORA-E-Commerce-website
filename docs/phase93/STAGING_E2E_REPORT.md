# VYORA — Staging E2E Report (Phase 93)

**Status:** **`BLOCKED`** — no staging deployment URL, PostgreSQL 16 staging DB, Razorpay TEST keys, or Brevo credentials were accessible in this container.

No staging E2E tests or staging screenshots were executed in Phase 93. Prior local preview results remain preserved and valid:
- `docs/phase91/browser-qa-results.json` & `docs/phase91/screenshots/` (5 viewports, `0` overflow, `0` broken images)
- `docs/phase89/screenshots/` (catalogue, PDP, cart `₹19,999 × 2 = ₹39,998`, checkout, admin login gate)
- `docs/phase87/screenshots/` (logged-in admin dashboard)

## Post-Deployment Staging E2E Checklist (Run After Manual Setup)
1. `GET https://<render-staging-host>/api/health` → `200`, `demoMode: true`, `database.provider: "postgres"`, `tableCount: 33`.
2. Browse homepage, search, catalogue, filters, PDP, cart quantity math, and checkout on Netlify staging URL.
3. Complete 1 Razorpay **TEST** payment and 1 failed test payment; verify order persists in PostgreSQL after Render restart.
4. Confirm 1 Brevo order confirmation email arrives at authorized test inbox.
5. Click WhatsApp button on desktop & mobile → opens `https://wa.me/917507559161?text=...`.
6. Log in to Admin Dashboard and verify Overview, Orders, Customers, and Settings load cleanly.
7. Capture real screenshots from the deployed staging URL at `1440×900`, `1366×768`, `768×1024`, `390×844`, and `375×812`.
