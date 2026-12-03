# EventNest — Comprehensive Engineering Learning & SDE-1 Interview Guide

> Designed for Master of Computer Applications (MCA) students and Software Engineer (SDE-1) candidates. Every explanation in this guide maps directly to real source files in this repository.

---

## 1. End-to-End Request Architecture

When a student loads EventNest or clicks a button in React:

```
React Component (e.g. RegisterPage.jsx / VerifyEmailPage.jsx)
   │
   ▼  Axios Instance (client/src/services/api.js)
   │  • Attaches Authorization: Bearer <accessToken> from memory
   │  • Attaches CSRF headers: X-Client-App: EventNest, X-Requested-With: XMLHttpRequest
   │  • Sets withCredentials: true (sends HttpOnly refreshToken cookie)
   ▼
Vite Dev Proxy (client/vite.config.js) / Vercel Rewrite (client/vercel.json)
   │  • Keeps all /api/v1/* calls strictly same-origin
   ▼
Express Pipeline (server/src/app.js)
   ├── 1. helmet() & cors() origin allowlist
   ├── 2. express.json({ limit: '15kb' }) + cookieParser()
   ├── 3. noSqlSanitize() (strips keys starting with $ or containing .)
   ├── 4. verifyCsrfHeader() (server/src/middlewares/csrfMiddleware.js)
   ├── 5. apiLimiter / authLimiter / otpVerifyIpLimiter (rateLimiter.js)
   ├── 6. verifyToken() + capability/role guards (authMiddleware.js)
   ├── 7. checkEventAction() / checkClubOwnership() (ownershipMiddleware.js -> authorizationService.js)
   └── 8. Controller -> Service / Mongoose Transaction -> errorHandler()
```

---

## 2. React Frontend Architecture

- **Global Contexts (`client/src/context/`):**
  - `ConfigContext.jsx`: Fetches institutional configuration dynamically from `GET /api/v1/config/public` (`campusName`, `branding`, `allowedEmailDomains`, `courses`, `departments`, `academicYears`, `sections`, `eventCategories`, `eligibilityRules`, `contactInfo`), eliminating hardcoded institutional strings.
  - `AuthContext.jsx`: Rehydrates user session silently via single-flight `/auth/refresh-token` cookie, stores short-lived access tokens strictly in JavaScript memory (`inMemoryToken` in `api.js`), tracks scoped `capabilities` (`canAccessOrganizerStudio`, `canAccessClubHeadDashboard`, `canAccessVolunteerScanner`, `canAccessAdminPanel`), syncs across tabs via `BroadcastChannel`, and remembers last active portal (`eventnest_last_dashboard`).
- **Route Guards (`ProtectedRoute.jsx`):** Checks `isInitializing`, redirects guests to `/login` preserving `from` location, and enforces `allowedRoles` and `requiredCapability` without stripping Student access.
- **Role Portals (`client/src/pages/`):**
  - `public/`: `HomePage`, `EventDirectoryPage`, `EventDetailPage`, `RegisterPage`, `VerifyEmailPage`, `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `AboutPage`, `ContactPage`, `NotFoundPage`.
  - `student/`: `StudentDashboard`, `MyTicketsPage`, `MyRegistrationsPage`, `StudentProfilePage`, `NotificationsPage`.
  - `organizer/`: `OrganizerDashboard`, `ClubHeadDashboard` (`/club-head/dashboard`), `ScannerHubPage` (`/organizer/scanner`), `CreateEventPage`, `EditEventPage`, `ManageEventsPage`, `EventRosterPage`, `GateScannerPage`.
  - `admin/`: `AdminDashboard`, `ProposalReviewPage`, `ClubManagementPage`, `UserManagementPage`, `VenueManagementPage`, `InstitutionalAnalyticsPage`, `AuditLogsPage`.

---

## 3. Database Design & MongoDB Indexes (`server/src/models/`)

1. **`User.js`:**
   - Uses a **partial unique index** on `universityRollNo`:
     ```javascript
     userSchema.index(
       { universityRollNo: 1 },
       { unique: true, partialFilterExpression: { universityRollNo: { $exists: true, $type: 'string', $gt: '' } } }
     );
     ```
     *Why?* Admin accounts do not have student roll numbers. Using `$gt: ''` guarantees two Admin accounts (or a legacy incomplete student without a roll number) never trigger a duplicate `null`/`""` error, while guaranteeing every non-empty roll number is globally unique.
   - Conditional Mongoose validation requires `universityRollNo`, `year`, and `section` on new `Student` accounts (`this.isNew && this.role === ROLES.STUDENT`), while allowing `Admin` accounts without them.
2. **`Session.js`:** Stores `userId`, `familyId`, `refreshTokenHash` (SHA-256), `consumedAt`, `isRevoked`, and a MongoDB TTL index `{ expiresAt: 1 }, { expireAfterSeconds: 0 }` so expired sessions self-clean automatically.
3. **`Venue.js`:** Stores `bookingVersion` integer for Optimistic Concurrency Control.
4. **`Event.js`:** Compound indexes `{ status: 1, startDate: 1 }`, `{ venueRef: 1, status: 1, startDate: 1, endDate: 1 }`, `{ organizerRef: 1, status: 1 }`, and a full-text search index.
5. **`Registration.js`:** Compound unique index `{ eventId: 1, studentId: 1 }` prevents a student from holding two active rows for one event, paired with `ticketVersion` so re-registration rotates credentials safely.

---

## 4. Three-Tier Registration Validation & 6-Digit Email OTP

### Why 3 Tiers?
- **React Frontend (`RegisterPage.jsx`):** Instant field-by-field feedback, explicit `"Select Department"`, `"Select Academic Year"`, `"Select Section"` placeholders (forcing deliberate selection instead of silent defaults), password visibility toggles, and double-submit locking.
- **Express Backend (`authController.js`):** Never trusts client validation. Trims inputs, rejects whitespace-only strings, validates domains against active `CampusConfig.allowedEmailDomains`, validates 10-digit phone & roll formats, checks password complexity + confirmation match, and hardcodes `role: ROLES.STUDENT`.
- **Mongoose Schema (`User.js`):** Last line of defense before database persistence.

### How the 6-Digit Email OTP Is Protected (`authController.js`)
1. Generated via CSPRNG: `crypto.randomInt(0, 1000000).toString().padStart(6, '0')` (preserves leading zeroes).
2. Bound with HMAC-SHA256 using `OTP_SECRET`:
   `HMAC(OTP_SECRET, "${userId}:${email}:${challengeId}:${otp}:EMAIL_VERIFICATION")`.
   Even if the database is leaked, attackers cannot recover the 6-digit OTP or brute-force without `OTP_SECRET`.
3. Checked using `crypto.timingSafeEqual` to prevent timing side-channel leaks.
4. Protected by 5-minute TTL, 5-attempt cap per challenge, 60-second resend cooldown, IP+account rate limiters, and atomic `User.findOneAndUpdate({ isEmailVerified: false, emailOtpChallengeId, emailOtpDigest, ... })` consumption so concurrent requests cannot reuse the same OTP.

---

## 5. Nodemailer & Real Gmail SMTP (`server/src/services/emailService.js`)

- Uses `EMAIL_MODE=smtp` independently of `NODE_ENV`, so real emails work in both development and production.
- Uses STARTTLS on port 587 (`secure: false, requireTLS: true`) with sanitized failure handling (never logs `SMTP_PASS`, never silently fakes success).
- If user creation succeeds in DB but SMTP delivery throws, `register` preserves the unverified user, clears cooldown so they can retry immediately, and returns `503` with recovery instructions.
- Automated tests switch to `EMAIL_MODE=test` cleanly so integration tests verify OTPs deterministically without hitting external Gmail quotas.

---

## 6. Session Security: JWT, Atomic Rotation, Cookies, CORS & CSRF

1. **Access Token + Session Binding (`sid`):**
   - `generateAccessToken(user, session._id)` embeds `sid` inside the 15-minute JWT.
   - `verifyToken` (`authMiddleware.js`) checks BOTH `Session.findOne({ _id: decoded.sid, isRevoked: false })` AND `User.findById(decoded.id)`.
   - Result: Logout, password reset, suspension, or token-theft revocation invalidates even existing 15-minute access tokens on the very next request!
2. **Concurrency-Safe Atomic Rotation (`authService.js`):**
   - `Session.findOneAndUpdate({ refreshTokenHash, consumedAt: null, isRevoked: false, expiresAt: { $gt: now } }, { $set: { consumedAt: now, isRevoked: true } })` guarantees strictly one request consumes a token.
   - Concurrent browser tab refreshes within a **5-second grace window** receive `409 REFRESH_RACE_CONFLICT` without revoking the user's family; replays *after* 5 seconds trigger immediate family revocation (`Session.updateMany({ userId, familyId }, { isRevoked: true })`).
3. **Frontend Single-Flight Refresh (`api.js`):** Multiple simultaneous 401 responses on page load share a single `refreshPromise` so they don't send duplicate refresh calls.

---

## 7. Concurrency, Race Conditions & ACID Transactions

### Venue Double-Booking Prevention (`adminController.js`)
- Overlap condition: `existingStart < requestedEnd AND existingEnd > requestedStart`.
- Executed inside `session.withTransaction()` combined with Optimistic Concurrency Control:
  `Venue.findOneAndUpdate({ _id: venue._id, bookingVersion: venue.bookingVersion }, { $inc: { bookingVersion: 1 } }, { session })`.
- If two administrators approve conflicting events at the exact same millisecond, the second transaction sees a stale `bookingVersion`, aborts (`409`), and zero double-bookings occur.

### Seat Capacity & QR Ticket Versioning (`registrationController.js`)
- `registerForEvent` runs inside `session.withTransaction()`, atomically verifying `registeredCount < maxCapacity` via `Event.findOneAndUpdate({ _id: eventId, registeredCount: { $lt: event.maxCapacity } }, { $inc: { registeredCount: 1 } }, { session })`.
- Re-registration after cancellation generates a new `ticketNumber` and increments `ticketVersion`, while `scanQRCode` verifies `payloadVersion === ticketRecord.ticketVersion` using `crypto.timingSafeEqual` and atomically updates `{ status: 'REGISTERED' }` $\rightarrow$ `'ATTENDED'`.
- `manualCheckIn` enforces identical event status, time-window, ownership, and atomic single-use `findOneAndUpdate` rules.

---

## 8. Common SDE-1 Interview Questions & Answers

1. **Q: How did you prevent horizontal privilege escalation (IDOR) in organizer APIs?**  
   *A:* Every organizer route under `/events/:id/*` and `/registrations/events/:eventId/*` passes through `checkEventOwnership` (`ownershipMiddleware.js`), which verifies `event.organizerRef.toString() === req.user._id.toString()` unless `req.user.role === 'Admin'`.
2. **Q: How did you protect CSV exports from Excel formula injection?**  
   *A:* In `exportAttendeeCSV`, `sanitizeCsvCell()` prefixes any cell value starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a leading single quote (`'`) before CSV-escaping quotes, preventing spreadsheets from executing attacker-injected formulas when an organizer opens the export.
3. **Q: Why did you change roster search in `getEventRoster` from array `.filter()` to MongoDB queries?**  
   *A:* Filtering in JavaScript *after* `.skip().limit()` only searches the current page and corrupts `totalItems` / `totalPages`. Matching `User` IDs first and applying `$or: [{ ticketNumber }, { studentId: { $in: userIds } }]` before `.skip().limit()` makes search and pagination accurate across all pages.
4. **Q: What happens if two students register simultaneously when only 1 seat remains?**  
   *A:* Inside `session.withTransaction()`, `Event.findOneAndUpdate({ _id, registeredCount: { $lt: maxCapacity } }, { $inc: { registeredCount: 1 } })` acquires a document write lock on the event; only the first transaction increments `registeredCount` to `maxCapacity`, and the second fails cleanly with HTTP 400 (`maxCapacity` reached).
