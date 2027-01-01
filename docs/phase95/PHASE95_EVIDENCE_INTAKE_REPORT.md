# VYORA — Phase 95 Staging Evidence Intake Report

**Date:** 2027-01-01  
**New Evidence Received in Phase 95:** None (awaiting manual external setup & non-secret evidence).  
**Redundant Local Checks:** Skipped per Phase 95 instructions (verified Phase 87–92 local baseline preserved).

## Current Status by Integration
| Area | Status | Evidence Source |
| --- | --- | --- |
| LOCAL | **`PASS`** | Independently verified (Phases 87–92) |
| DATABASE (PostgreSQL 16 Staging) | **`BLOCKED`** | Awaiting non-secret `npm run db:health` output |
| RENDER (Staging Backend) | **`BLOCKED`** | Awaiting staging URL & `/api/health` JSON |
| NETLIFY (Staging Frontend) | **`BLOCKED`** | Awaiting staging URL & storefront/WhatsApp check |
| RAZORPAY TEST | **`PARTIAL`** | Code verified locally; awaiting sandbox test evidence |
| BREVO | **`PARTIAL`** | `6/6` mock tests verified locally; awaiting delivery timestamp |
| WHATSAPP (`917507559161`) | **`PARTIAL`** | Manifests & Phase 89 build verified locally; awaiting deployed check |
| STAGING E2E | **`BLOCKED`** | Blocked on external staging setup |
| PRODUCTION | **`BLOCKED`** | Must remain blocked until staging passes + explicit approval |

## Validation Rules Applied on Intake
- Accept **only non-secret evidence** (never passwords, API keys, tokens, full `DATABASE_URL` URIs, or webhook secrets).
- Verify URL formats use `https://` and refer to **staging** (not production).
- Compare `GET /api/health` JSON for `status: "ok"`, `demoMode: true`, `database.provider: "postgres"`, `tableCount: 33`.
- Compare applied migration versions & SHA-256 checksums against `src/db/schema-postgres.ts` (`001`–`005`, documented in `docs/phase90/DATABASE_MIGRATION_REPORT.md`).
- Confirm Razorpay evidence references **TEST** mode (`rzp_test_` / sandbox) — never live charges.
- Always label entries **`User-Provided`** vs. **`Independently Verified`**.

## Safeguards Preserved
`VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"`, zero production migrations, zero live payments, zero production deployment, zero GitHub push, zero secrets exposed.
