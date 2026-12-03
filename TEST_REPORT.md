# EventNest — Quality Assurance & Test Execution Report

**Application:** EventNest — Campus Event Management Platform  
**Test Execution Timestamp:** 2026-12-02  
**Runtime:** Node.js v22.20.0 (`node:test` + `node:assert/strict`)  
**Isolated Test Database:** `eventnext_integration_test` (MongoDB Atlas Replica Set — live `eventnext` database preserved intact)  

---

## 1. Overall Verification Matrix

| Check Category | Target / Command | Outcome | Details |
| :--- | :--- | :---: | :--- |
| **Unit Tests** | `npm --prefix server run test:unit` | **PASSED** | 5 suites, 21/21 cases passed (role forcing, bcrypt, HMAC-SHA256 QR, interval math, OCC) |
| **Express API Integration Tests** | `npm --prefix server run test:integration` | **PASSED** | 7 suites, 10/10 workflows passed against Atlas `eventnext_integration_test` (`EMAIL_MODE=test`) |
| **Concurrency Tests** | Included in suites `01`, `02`, `03`, `04`, `05`, `07` | **PASSED** | Concurrent OTP verify, refresh rotation, OCC venue approvals, last-seat registration, manual check-in, invitation accept, password reset |
| **Authorization & Security Tests** | Included in suites `03`, `05`, `06` | **PASSED** | Cross-club event creation/edit (`403`), volunteer scope (`403`), expired team/volunteer (`403`), media ownership (`403`/`404`/`409`), private member roster (`401`/`403`) |
| **Cloudinary Connectivity** | `npm --prefix server run verify:cloudinary` | **PASSED** | Live ping verified (`cloudName: dfdnrqk8`) |
| **Gmail SMTP Connectivity** | `npm --prefix server run verify:smtp` | **PASSED** | Live STARTTLS verified (`smtp.gmail.com:587`, sender `"EventNest" <...>`) |
| **Frontend ESLint** | `npm --prefix client run lint` | **PASSED (0 errors)** | 0 errors, 22 warnings (unused icons / hook deps in existing pages) |
| **Frontend Production Build** | `npm --prefix client run build` | **PASSED** | Vite v5.4.21 transformed 2,040 modules cleanly with 0 errors (`dist/` generated with vendor/ui chunk splitting) |
| **Live HTTP Smoke Check** | `http://localhost:5173/{,favicon.svg,api/v1/health,api/v1/config/public,api/v1/events}` | **PASSED** | All 5 endpoints returned HTTP `200` (`favicon.svg` served as `image/svg+xml`) |
| **Dependency Security Audit** | `npm audit --omit=dev` | **REPORTED** | 0 critical, 2 high, 1 moderate, 0 low (documented in `SECURITY_REVIEW.md`) |
| **End-to-End Browser & 768px Audit** | `chrome_devtools` browser subagent | **BLOCKED** | Chrome remote debugging (`DevToolsActivePort`) unavailable in session — see `MANUAL_TEST_CHECKLIST.md` |
| **Physical Mobile Camera & Real Inbox** | Manual device verification | **MANUAL REQUIRED** | See `MANUAL_TEST_CHECKLIST.md` |

---

## 2. Integration Test Suites (`server/tests/integration/`)

1. **`01_registration_otp.test.js` (3/3 PASS):** Registration validation, Student role enforcement, 6-digit HMAC OTP verification, 60s cooldown, 5-attempt lockout, expiry, concurrent verification atomicity.
2. **`02_auth_sessions_profile.test.js` (2/2 PASS):** Concurrent refresh grace window (`[200, 409]`), replay reuse family revocation, logout revocation, mandatory suspension reason + session lock, 6-digit OTP password reset, profile mass-assignment protection.
3. **`03_events_venues_occ.test.js` (1/1 PASS):** Venue creation, Student promotion, capacity validation, draft visibility guard (`404`), IDOR protection (`403`), rejection remarks, resubmission, concurrent OCC venue approval (`[200, 409]`).
4. **`04_registration_qr_dynamic.test.js` (1/1 PASS):** Transactional registration, cancellation, re-registration credential rotation (`ticketVersion: 2`), last-seat race, forged/duplicate QR rejection, atomic manual check-in, DB-level roster search, CSV formula neutralization, completed-event feedback enforcement, live analytics.
5. **`05_clubs_invitations_rbac.test.js` (1/1 PASS):** Club creation, Club Head appointment preserving `Student` role, private `GET /clubs/:id/members` protection (`401`/`403`/`200`), atomic concurrent invitation acceptance (`[200, 409]`), unauthorized/expired club event creation blocked (`403`), event-scoped volunteer QR scan (`200` Event A / `403` Event B / `403` CSV / `403` expired), revoked organizer immediate rejection (`403`), `AuditLog` verification.
6. **`06_media_ownership_validation.test.js` (1/1 PASS):** Magic-byte image validation rejecting disguised payloads (`400`), volunteer upload blocked (`403`), campus-logo & cross-club logo blocked (`403`), cross-organizer deletion blocked (`403`), foreign `publicId` claiming blocked (`403`), referenced asset deletion blocked (`409`), unknown `publicId` blocked (`404`), safe replacement cleaning old unreferenced asset after DB commit.
7. **`07_recovery_notifications_feedback_config.test.js` (1/1 PASS):** Concurrent password reset OTP & token consumption (`[200, 409]` / `[200, 400]`), `REGISTERED`+`ATTENDED` announcements excluding `CANCELLED`, notification pagination + private isolation + mark-all-read, ongoing feedback rejection (`400`) vs completed feedback (`201`), dynamic category/department/course/year configuration, last-admin suspension guard (`400`), `EmailDeliveryLog` tracking.
