# VYORA — Production Readiness Checklist (Phase 94)

- [x] Local TypeScript, Vite build, `npm audit` (`0` vulns), security suite (`13/13`), integration suites, SQLite preview integrity, and 5-viewport local Playwright QA verified (Phases 87–91).
- [x] `render.yaml` preserves `VYORA_DEMO_MODE="1"` and `RAZORPAY_MODE="test"`.
- [x] `render.yaml` and `netlify.toml` configure `VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`.
- [ ] PostgreSQL 16 staging verified (`npm run db:health` + Migrations `001`–`005` + backup/restore).
- [ ] Render staging deployed & `/api/health` returns `provider: "postgres"`, `tableCount: 33`.
- [ ] Netlify staging deployed & connected to Render with matching `ALLOWED_ORIGINS` and `VYORA_PROXY_SECRET`.
- [ ] Razorpay TEST order, success, failure, signature check, and webhook verified.
- [ ] Brevo test order confirmation email delivered to authorized inbox.
- [ ] Deployed WhatsApp Click-to-Chat opens `https://wa.me/917507559161?text=...`.
- [ ] Staging customer E2E + admin 32-item sidebar verified in real browser.
- [ ] Explicit owner approval granted before switching `VYORA_DEMO_MODE` to `"0"` or deploying production.
