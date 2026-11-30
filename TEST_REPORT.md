# EventNest — Quality Assurance & Test Execution Report

**Application:** EventNest — Campus Event Management Platform  
**Test Execution Timestamp:** 2026-11-30T13:44:00+05:30  
**Runtime:** Node.js v22.20.0 (`node:test` + `node:assert/strict`)  
**Isolated Test Database:** `EventNest_integration_test` (MongoDB Atlas Replica Set — Real `EventNest` database completely preserved)

---

## 1. Overall Verification Matrix

| Check Category | Target / Command | Outcome | Details |
| :--- | :--- | :---: | :--- |
| **Unit Tests** | `npm --prefix server run test:unit` (5 suites, 21 cases) | **PASSED** | 21/21 cases passed (role forcing, bcrypt, HMAC-SHA256 ticket signing + version rotation, interval math, OCC simulation) |
| **Express API Integration Tests** | `npm --prefix server run test:integration` (4 suites, 7 comprehensive workflows) | **PASSED** | Live HTTP requests against Express `app.js` + MongoDB Atlas `EventNest_integration_test` replica set (`EMAIL_MODE=test`) |
| **Frontend Production Build** | `npm --prefix client run build` | **PASSED** | Vite v5.4.21 transformed 2,030 modules cleanly with 0 errors (`dist/` generated) |
| **Live Server & Vite Proxy Smoke Check** | `http://localhost:5173/api/v1/{health,config/public,events}` + `/` | **PASSED** | Real Express server (port 5000) connected to Atlas `EventNest` + Vite dev proxy (port 5173) verified live |
| **Non-Destructive Index Migration** | `node server/src/utils/migrateIndexes.js` | **PASSED** | Normalized 1 legacy empty `universityRollNo` without deleting records; synchronized partial unique index |
| **Gmail SMTP Connectivity Check** | `npm --prefix server run verify:smtp` | **PASSED** | STARTTLS verified successfully against `smtp.gmail.com:587` with real credentials; sender formatted as `"EventNest" <user@domain>` |
| **End-to-End Browser Audit** | Browser Subagent walkthrough (Desktop + Mobile viewports) | **BLOCKED** | `chrome_devtools` MCP server / browser automation tools were unavailable in the current environment session |
| **Static Linter (`npm run lint`)** | Workspace lint command | **UNTESTED** | No ESLint script is configured in `client/package.json` or `server/package.json` |

---

## 2. Genuine Express API Integration Test Coverage (`server/tests/integration/`)

All integration tests execute genuine HTTP requests (with cookie jar, `X-Client-App: EventNest`, `X-Requested-With`, and JWT Bearer headers) against the live Express router and a real MongoDB Atlas replica set:

### Suite A: Registration Validation & 6-Digit Email OTP (`01_registration_otp.test.js`) — **PASSED (3/3)**
- Verified rejection (`400`) for every missing mandatory field (`fullName`, `email`, `universityRollNo`, `department`, `year`, `section`, `phoneNumber`, `password`), whitespace-only inputs, password confirmation mismatches, and disallowed email domains.
- Verified public signup ignores `{ role: 'Admin' }` and persists `Student`; never stores `confirmPassword`; never leaks plaintext OTPs in API responses or unhashed digests in MongoDB.
- Verified duplicate email (`409`) and duplicate `universityRollNo` (`409`).
- Verified unverified accounts are rejected on login (`403`, `requiresVerification: true`).
- Verified 60-second resend cooldown (`429`), 5-attempt invalid OTP challenge lockout, old challenge invalidation on resend, expired OTP rejection (`400`), concurrent OTP verification atomicity (`Promise.all` $\rightarrow$ strictly one `200`), OTP reuse prevention, and successful verified login.

### Suite B: Authentication, Concurrency-Safe Session Rotation & Profile (`02_auth_sessions_profile.test.js`) — **PASSED (2/2)**
- Verified invalid login rejection (`401`).
- Verified concurrent refresh token rotation (`Promise.all` inside 5-second grace window returns `[200, 409]` WITHOUT wrongly terminating the user's active session family!).
- Verified true replay reuse outside the grace window terminates the entire `Session` family and immediately blocks `sid`-bound access tokens (`401`).
- Verified logout immediately invalidates both refresh cookies and existing `sid`-bound access tokens.
- Verified admin suspension (`PATCH /admin/users/:id/status`) immediately locks out active tokens (`401`).
- Verified forgot/reset password revokes all active sessions and permits login with the new password.
- Verified `/users/profile` omits sensitive fields and prevents `role`/`isEmailVerified` mass assignment.

### Suite C: Event Lifecycle, IDOR Guards, Venues & Concurrent OCC Approvals (`03_events_venues_occ.test.js`) — **PASSED (1/1)**
- Verified Admin venue creation, Student role promotion to Organizer, and unauthorized Student creation block (`403`).
- Verified capacity exceeding venue capacity rejection (`400`).
- Verified `DRAFT` creation, public visibility guard (`404` for drafts to public), IDOR modification block (`403` to non-owner organizer), draft edit + submission (`PATCH /events/:id/submit`), rejection requiring mandatory remarks (`400` on blank remarks), and `REJECTED` resubmission (`PUT /events/:id/resubmit`).
- Verified concurrent overlapping Admin approval race (`Promise.all` on two conflicting pending proposals $\rightarrow$ strictly `[200, 409]`, `Venue.bookingVersion === 1`), and verified the approved event immediately appears on `GET /events`.

### Suite D: Transactional Registration, QR Gate Scanner, Roster Search, CSV & Analytics (`04_registration_qr_dynamic.test.js`) — **PASSED (1/1)**
- Verified registration, duplicate prevention (`409`), cancellation rollback, and re-registration credential rotation (`ticketVersion: 2` + new `ticketNumber`) causing old cancelled v1 QR passes to be rejected (`400`).
- Verified concurrent last-seat race (3 concurrent students racing for 1 remaining seat $\rightarrow$ strictly `1` succeeds with `201`, final `registeredCount === 2`).
- Verified forged QR rejection, valid QR gate scan (`200 VALID`), duplicate QR check-in block (`409 DUPLICATE`), and concurrent atomic manual roll-number check-in (`[200, 409]`).
- Verified DB-level roster search filtering occurs before pagination (`totalItems` accurate).
- Verified unauthorized CSV block (`403`) and Excel formula-injection neutralization (`'=HYPERLINK...`).
- Verified attendee-only feedback enforcement (`201` attended vs `403` non-attended) and live MongoDB-calculated Organizer and Admin turnout analytics.

---

## 3. Remaining Manual Verification Required

1. **Real Gmail SMTP Delivery & Inbox Confirmation:** Update `SMTP_HOST=smtp.gmail.com` in `server/.env` (and remove spaces in `SMTP_PASS` if copying directly from Google's 16-char prompt), then run `npm --prefix server run verify:smtp` and complete one live registration to verify actual Gmail inbox delivery.
2. **Visual & Responsive Browser Inspection (375px / 768px / 1024px / 1440px):** Open `http://localhost:5173` in Chrome/Edge after starting both servers to visually verify responsive layouts, interactive camera permissions on `GateScannerPage`, and all navigation paths because automated `chrome_devtools` tools were unavailable in this environment.
