# Render Staging Setup (Owner-Executable Steps)

**Status:** `BLOCKED` (no dashboard access in this container). Do **not** create a duplicate service if a staging service already exists.

1. Open **Render Dashboard** → select your **staging** Web Service (separate from production `vyora-api-b2xc.onrender.com`).
2. Confirm settings match `render.yaml`:
   - Repository: `sakshipatil66/VYORA-E-Commerce-website` (staging branch)
   - Root directory: `.` (repo root)
   - Runtime: Node `22` (`NODE_VERSION="22"`)
   - Build command: `npm install && npm run build`
   - Start command: `npm run start`
   - Health-check path: `/api/health`
3. Add environment variables from `ENVIRONMENT_VARIABLE_REPORT.md` directly in **Environment** (keep `VYORA_DEMO_MODE="1"` and `RAZORPAY_MODE="test"`).
4. Deploy staging and verify `GET https://<render-staging-host>/api/health` returns HTTP `200` with `database.provider: "postgres"` and `demoMode: true`.
