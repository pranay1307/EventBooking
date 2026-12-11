# EventNest — Regression & Verification Test Report

**Report Date:** 2026-12-11  
**Branch:** `eventnest-final-corrections` (`8840f84` + Stage 9 docs)  
**Main Database (`eventnext`):** Untouched (preserved)  
**Test Database (`eventnext_integration_test`):** Isolated via `server/tests/integration/testHarness.js`

---

## 1. Backend Unit Tests (`npm --prefix d:\EventNest\server run test:unit`)
- **Result:** **21 / 21 PASS** (`5` suites, `0` failed, `0` skipped, `1,816.87ms` / `~1.8s`)
- **Coverage:** Auth role enforcement, domain policy, bcrypt hashing, SHA-256 token hashing, proposal state machine, IDOR guard, HMAC-SHA256 QR signing/tamper/wrong-event/duplicate check-in, capacity limits, venue interval overlap & OCC.

## 2. Backend Integration Tests (`npm --prefix d:\EventNest\server run test:integration`)
- **Database Isolation Proof (`server/tests/integration/testHarness.js:24-62`):**
  - Connects explicitly with `{ dbName: 'eventnext_integration_test' }`.
  - Enforces runtime guard: `if (mongoose.connection.name !== 'eventnext_integration_test') throw new Error('SAFETY ABORT...')`.
  - `cleanTestDatabase()` also checks `mongoose.connection.name !== TEST_DB_NAME` before clearing collections.
  - Forces `EMAIL_MODE = 'test'` so no real emails are sent to campus users.
- **Latest Run Result:** **12 / 12 PASS** (`8` suites, `0` failed, `0` skipped, `119,586.63ms`):
  1. `01_auth_register_otp.test.js` (`3/3` PASS)
  2. `02_auth_sessions_profile.test.js` (`2/2` PASS)
  3. `03_events_venues_occ.test.js` (`1/1` PASS)
  4. `04_registration_qr_dynamic.test.js` (`1/1` PASS)
  5. `05_clubs_invitations_rbac.test.js` (`1/1` PASS)
  6. `06_media_ownership_validation.test.js` (`1/1` PASS)
  7. `07_recovery_notifications_feedback_config.test.js` (`1/1` PASS — updated assertion to filter `emailType` cleanly)
  8. `08_qa_final_corrections.test.js` (`2/2` PASS — verified `QA-001`, `QA-002`, `QA-003`, `QA-014`, `QA-015`, `QA-019`, `QA-022`, `QA-029`, `QA-030`, `QA-033`, `QA-036`, and tracked announcement emails)

## 3. Dependency Audit (`npm audit`)
- **Before Upgrades:**
  - Full: `9` vulnerabilities (`2` critical, `3` high, `4` moderate)
  - Production (`--omit=dev`): `5` vulnerabilities (`2` critical, `2` high, `1` moderate)
- **After Upgrades (`mongoose@9.13.4`, `nodemailer@10.6.6`, `react-router-dom@7.18.7`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`):**
  - Full: `2` moderate (`nodemon` -> `minimatch` dev-only)
  - Production (`--omit=dev`): **`0` vulnerabilities**

## 4. Frontend Lint & Production Build
- **ESLint (`npm --prefix d:\EventNest\client run lint`):** **0 errors**, `22` warnings (`react-hooks/exhaustive-deps` / `no-unused-vars`).
- **Production Build (`npm --prefix d:\EventNest\client run build` with Vite `v8.4.2`):** **PASS** (`2,029` modules transformed in `2.95s`).
- **Bundle Size Comparison:**
  - **Before (`Vite 5`):** Main entry `index.js` = **`788.98 kB`** (`207.76 kB` gzip)
  - **After (`Vite 8` + `React.lazy` + Rolldown `manualChunks`):**
    - Main entry `index.js` = **`108.38 kB`** (`23.68 kB` gzip) — **86.3% reduction**
    - `vendor.js` = `171.85 kB` (`56.88 kB` gzip)
    - `ui.js` = `187.23 kB` (`64.24 kB` gzip)
    - `qr.js` = `389.68 kB` (`115.82 kB` gzip, lazy-loaded only on ticket/scanner routes)
    - Route chunks: `2.28 kB` – `24.61 kB` each

## 5. SMTP, Browser & Device Verification Status
- **SMTP (`npm --prefix d:\EventNest\server run verify:smtp` with Nodemailer `10.6.6`):** **VERIFIED** (`smtp.gmail.com:587`, STARTTLS).
- **Browser E2E / Responsive Viewport Testing (`360px–1366px`):** **DEFERRED / MANUAL VERIFICATION REQUIRED** (`chrome_devtools` MCP unavailable).
- **Physical Mobile Camera QR Scanning, Real Gmail Inbox Delivery & HTTPS Staging:** **UNVERIFIED / MANUAL VERIFICATION REQUIRED**.
