# VYORA — External Access Matrix (Phase 92)

Checked strictly by presence (no secret values inspected or printed).

| Service | Available | Missing | Authorized | Not Authorized | Live Verified |
| --- | --- | --- | --- | --- | --- |
| **PostgreSQL 16** | No | `DATABASE_URL`, `psql`, `postgres`, `pg_isready`, `neonctl`, `docker` | No | Yes (no credentials/host) | **No (`BLOCKED`)** |
| **Render Staging** | No | `RENDER_API_KEY`, `render` CLI | No | Yes (no token) | **No (`BLOCKED`)** |
| **Netlify Staging** | No | `NETLIFY_AUTH_TOKEN`, `netlify` CLI | No | Yes (no token) | **No (`BLOCKED`)** |
| **Razorpay TEST** | No | `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | No | Yes (no keys) | **No (`PARTIAL` — code verified)** |
| **Brevo Email** | No | `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM` | No | Yes (no key/sender) | **No (`PARTIAL` — `6/6` mock verified)** |
| **WhatsApp Click-to-Chat** | Static manifest only | Build env in preview; deployed site URL check | N/A (`wa.me` link only) | No Cloud API requested | **No (`PARTIAL` — bundle embed verified in Phase 89)** |
| **GitHub** | No | `GITHUB_TOKEN`, `GH_TOKEN`, `gh` CLI, `.git` dir | No | Yes (no remote/token) | **No (`BLOCKED`)** |
| **Local SQLite Preview & Playwright** | **Yes** | None | **Yes** | No | **Yes (`PASS` — Phase 87–91)** |
