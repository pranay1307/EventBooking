# EventNest — Regression & Verification Test Report

**Report Date:** 2026-12-11 (Targeted Gap-Closure Final)  
**Branch:** `eventnest-final-corrections`  
**Main Database (`eventnext`):** Untouched (preserved)  
**Test Database (`eventnext_integration_test`):** Isolated via `server/tests/integration/testHarness.js`

---

## 1. Backend Unit Tests (`npm --prefix d:\EventNest\server run test:unit`)
- **Result:** **21 / 21 PASS** (`5` suites, `0` failed, `0` skipped, `3,451.53ms`)
- **Coverage:** Auth role enforcement, domain policy, bcrypt hashing, SHA-256 token hashing, proposal state machine, IDOR guard, HMAC-SHA256 QR signing/tamper/wrong-event/duplicate check-in, capacity limits, venue interval overlap & OCC.

## 2. Backend Integration Tests (`npm --prefix d:\EventNest\server run test:integration`)
- **Database Isolation Proof (`server/tests/integration/testHarness.js`):**
  - Refuses to run in `NODE_ENV=production`.
  - Uses `process.env.MONGO_TEST_URI || process.env.MONGO_URI || config.mongoUri` with explicit `{ dbName: 'eventnext_integration_test' }`.
  - Enforces runtime guard: `if (mongoose.connection.name !== TEST_DB_NAME || mongoose.connection.name === 'eventnext') throw new Error('SAFETY ABORT...')`.
  - `cleanTestDatabase()` re-verifies `mongoose.connection.name === 'eventnext_integration_test'` before clearing collections.
  - Forces `EMAIL_MODE = 'test'` so no real emails are sent to campus users.
- **Latest Run Result:** **12 / 12 PASS** (`8` suites, `0` failed, `0` skipped, `132,213.39ms`):
  1. `01_auth_register_otp.test.js` (`3/3` PASS)
  2. `02_auth_sessions_profile.test.js` (`2/2` PASS)
  3. `03_events_venues_occ.test.js` (`1/1` PASS)
  4. `04_registration_qr_dynamic.test.js` (`1/1` PASS)
  5. `05_clubs_invitations_rbac.test.js` (`1/1` PASS)
  6. `06_media_ownership_validation.test.js` (`1/1` PASS)
  7. `07_recovery_notifications_feedback_config.test.js` (`1/1` PASS)
  8. `08_qa_final_corrections.test.js` (`2/2` PASS — includes optional empty `designation === ''` check, `TEMP_ORGANIZER`/`VOLUNTEER` scope & expiry, `allowedCourses`/`allowedDepartments` eligibility, controlled amendments, `EXPIRED` passes, IST CSV export, `ANNOUNCEMENT` & `CLUB_HEAD_APPOINTMENT` `EmailDeliveryLog` tracking, `academicStructure` enforcement, and `QA-036` prod error sanitization)

## 3. Dependency Audit (`npm audit`)
- **Before Upgrades:**
  - Full: `9` vulnerabilities (`2` critical, `3` high, `4` moderate)
  - Production (`--omit=dev`): `5` vulnerabilities (`2` critical, `2` high, `1` moderate)
- **After Upgrades (`mongoose@9.13.4`, `nodemailer@10.6.6`, `react-router-dom@7.18.7`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`):**
  - Full: `2` moderate (`nodemon` -> `minimatch` **dev-only** file watcher; not bundled or deployed in production)
  - Production (`--omit=dev`): **`0` vulnerabilities**

## 4. Frontend Lint & Production Build
- **ESLint (`npm --prefix d:\EventNest\client run lint`):** **0 errors**, **7 warnings** (reduced from `22` warnings; remaining 7 are 4 intentional mount/filter `exhaustive-deps` and 3 `html5-qrcode` callback params).
- **Production Build (`npm --prefix d:\EventNest\client run build` with Vite `v8.4.2`):** **PASS** (`2,030` modules transformed in `5.86s`).
- **Bundle Size Comparison:**
  - **Before (`Vite 5`):** Main entry `index.js` = **`788.98 kB`** (`207.76 kB` gzip)
  - **After (`Vite 8` + `React.lazy` + Rolldown `manualChunks`):**
    - Main entry `index.js` = **`109.83 kB`** (`23.92 kB` gzip) — **86.1% reduction**
    - `vendor.js` = `171.85 kB` (`56.88 kB` gzip)
    - `ui.js` = `187.61 kB` (`64.35 kB` gzip)
    - `qr.js` = `389.68 kB` (`115.82 kB` gzip, lazy-loaded only on ticket/scanner routes)
    - Route chunks (including new `ClubsDirectoryPage` `6.82 kB`): `2.28 kB` – `24.61 kB` each

## 5. CI, SMTP, Browser & Device Verification Status
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Updated with supported `steps.integration-env.outputs.enabled == 'true'` guard (not yet executed on GitHub runner).
- **SMTP (`npm --prefix d:\EventNest\server run verify:smtp`):** **VERIFIED** (`smtp.gmail.com:587`, STARTTLS).
- **Browser E2E / Responsive Viewport Testing (`360px–1366px`):** **PENDING / MANUAL VERIFICATION REQUIRED** (`chrome_devtools` MCP unavailable).
- **Physical Mobile Camera QR Scanning, Real Gmail Inbox Delivery & Live Vercel/Render Deployment:** **PENDING / MANUAL VERIFICATION REQUIRED**.
