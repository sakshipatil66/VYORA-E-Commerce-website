# VYORA — External Access Status (Phase 93)

| Provider / Service | Accessible? | Reason | Required Manual Access |
| --- | --- | --- | --- |
| PostgreSQL 16 (Neon / Render) | **No** | `DATABASE_URL`, `NEON_*`, `psql`, `postgres`, `neonctl` absent | Provider dashboard login to create/select staging branch/DB |
| Render | **No** | `RENDER_API_KEY`, `render` CLI absent | Render dashboard login for staging backend service |
| Netlify | **No** | `NETLIFY_AUTH_TOKEN`, `netlify` CLI absent | Netlify dashboard login for staging frontend site |
| Razorpay TEST | **No** | `RAZORPAY_*` env vars absent | Razorpay Dashboard → **Test Mode** API keys & webhook secret |
| Brevo | **No** | `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM` absent | Brevo Dashboard → SMTP & API key + verified sender |
| GitHub | **No** | `GITHUB_TOKEN`, `GH_TOKEN`, `gh`, `.git` absent | GitHub repository access outside this container |

> Reminder: Never paste secret values into project files, reports, or chat. Enter them directly in Render/Netlify encrypted environment-variable settings.
