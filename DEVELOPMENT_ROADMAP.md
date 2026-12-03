# Development Roadmap, Testing & Deployment Plan
## EventNest — Campus Event Management Platform for KIET Group of Institutions

**Document Version:** 2.0.0  
**Authors:** Senior Software Architect & Security Engineer  
**Target Duration:** 5 Sprints + Gap Closure Hardening  
**Target Environment:** Vercel (Frontend), Render (Backend), MongoDB Atlas (Database)  
**Status:** Implementation & Gap Closure Complete (see `FINAL_VERIFICATION_REPORT.md`)  

---

## 1. Roadmap & Architecture Phasing

The development plan structures EventNest as a production-grade, high-impact SDE-1 portfolio application. Essential MVP features are delivered first, followed by hardening and analytics.

```
Sprint 1: Identity, Auth & Privilege Protection (Weeks 1-2)
Sprint 2: Venue Management & Event Proposal Lifecycle (Weeks 3-4)
Sprint 3: Admin Review & Governance Engine (Weeks 5-6)
Sprint 4: Registrations, QR Passes & Live Gate Scanner (Weeks 7-8)
Sprint 5: Analytics, Feedback, CI/CD Hardening & Deployment (Weeks 9-10)
```

---

## 2. Pinned & Compatible Dependency Matrix

| Layer | Package | Pinned Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime** | `node` | `>=20.15.0 LTS` | Standardized execution runtime |
| **Backend** | `express` | `^4.19.2` | Core REST API web framework |
| **Backend** | `mongoose` | `^8.5.2` | MongoDB ODM with session transactions |
| **Backend** | `jsonwebtoken` | `^9.0.2` | JWT access token management |
| **Backend** | `bcryptjs` | `^2.4.3` | Password hashing (pure JS, no C++ compilation hurdles) |
| **Backend** | `cookie-parser` | `^1.4.6` | HttpOnly cookie parsing for refresh tokens |
| **Backend** | `cors` | `^2.8.5` | Cross-Origin Resource Sharing |
| **Backend** | `helmet` | `^7.1.0` | HTTP security response headers |
| **Backend** | `express-rate-limit`| `^7.4.0` | Brute force & abuse mitigation |
| **Backend** | `nodemailer` | `^6.9.14` | Email verification & alert dispatches |
| **Frontend** | `react` | `^18.3.1` | UI component library |
| **Frontend** | `react-dom` | `^18.3.1` | DOM rendering engine |
| **Frontend** | `vite` | `^5.4.1` | Frontend build bundler and dev server |
| **Frontend** | `react-router-dom` | `^6.26.0` | Client-side routing with layout guards |
| **Frontend** | `axios` | `^1.7.4` | HTTP client with automatic refresh interceptors |
| **Frontend** | `tailwindcss` | `^3.4.10` | Responsive CSS styling |
| **Frontend** | `motion` | `^11.3.28` | Motion for React (fluid UI animations, modal transitions) |
| **Frontend** | `lucide-react` | `^0.428.0` | Modern SVG icon set |
| **Frontend** | `qrcode.react` | `^3.1.0` | SVG/Canvas QR pass rendering |
| **Frontend** | `html5-qrcode` | `^2.3.8` | In-browser camera QR code decoding |

---

## 3. Sprint Breakdown, Acceptance Criteria & Security Test Cases

### Sprint 1: Identity, Auth & Privilege Protection (Weeks 1-2)
- **Scope:** Project monorepo scaffolding; Vite + Tailwind frontend; Express backend; User schema with bcrypt; forced Student role on signup; email verification token flow; refresh token rotation with hashed storage; Admin CLI bootstrapping script (`npm run seed:admin`).
- **Deliverables:**
  - `server/src/utils/seeder.js` reading `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
  - Auth routes: `/register`, `/verify-email`, `/login`, `/me`, `/refresh-token`, `/logout`.
  - Axios client with auto-refresh interceptors and cookie support (`withCredentials: true`).
  - Frontend Pages: `LoginPage`, `RegisterPage`, `VerifyEmailPage`, `ProfilePage`.
- **Measurable Acceptance Criteria:**
  - [ ] Users can register with valid email domain; verification token is generated and dispatched.
  - [ ] Unverified users cannot perform actions gated by `requireVerifiedEmail`.
  - [ ] Submitting verification token marks `isEmailVerified: true`.
  - [ ] Login sets a 15-minute access token in response body and a 7-day HttpOnly cookie.
  - [ ] Session is maintained across browser reloads.
- **Specific Security Test Cases:**
  - **SEC-01 (Privilege Escalation Defense):** Send `POST /api/v1/auth/register` with `{ role: "Admin" }` and `{ role: "Organizer" }`. Verify created document strictly has `role === 'Student'`.
  - **SEC-02 (Admin Seed Isolation):** Verify `POST /api/v1/auth/register` cannot create Admin accounts. Verify `npm run seed:admin` creates an Admin idempotently without exposing credentials via HTTP.
  - **SEC-03 (Refresh Token Theft & Reuse Detection):** Call `/refresh-token` with a valid cookie, obtain new rotated token. Simulate replay of the *consumed* token after the 5s race grace window. Verify server returns `401 Unauthorized` and revokes the active `Session` family for that user.
  - **SEC-04 (Hashed Token Storage):** Inspect MongoDB directly. Verify raw refresh tokens are never stored; only SHA-256 hashes are present.
  - **SEC-05 (Cookie Security):** Inspect `/login` response headers. Verify `refreshToken` cookie has `HttpOnly`, `SameSite=Lax`, and path restricted to `/api/v1/auth`.

---

### Sprint 2: Venue Management & Event Proposal Lifecycle (Weeks 3-4)
- **Scope:** Venue model & CRUD (Admin only); simplified interval collision query ($S_1 < E_2 \land E_1 > S_2$); Event model with state machine; Organizer proposal creation and editing; public event discovery feed with category and text search; resource ownership middleware (`checkEventOwnership`); proposal visibility guard.
- **Deliverables:**
  - Venue controllers and availability endpoint.
  - Event controllers: Create proposal, list public events, get event details, update proposal, cancel event.
  - Ownership middleware `checkEventOwnership` enforcing IDOR defense.
  - Frontend Pages: `HomePage`, `EventDirectoryPage`, `EventDetailPage`, `OrganizerDashboard`, `CreateProposalPage`.
- **Measurable Acceptance Criteria:**
  - [ ] Public users can search and filter approved events by category and keyword.
  - [ ] Organizers can submit proposals; status defaults to `PENDING_APPROVAL`.
  - [ ] Proposal creation warns or blocks if the requested venue has an existing overlapping booking.
  - [ ] Organizers can view and edit their own proposals in `DRAFT` or `PENDING_APPROVAL`.
- **Specific Security Test Cases:**
  - **SEC-06 (Proposal Visibility Protection):** Create a proposal with status `PENDING_APPROVAL`. As an unauthenticated user and as an unprivileged Student, call `GET /api/v1/events/:id`. Verify response is `404 Not Found`.
  - **SEC-07 (IDOR Defense on Proposals):** Log in as Organizer A. Send `PUT /api/v1/events/:id` targeting an event owned by Organizer B. Verify server returns `403 Forbidden`.
  - **SEC-08 (Simplified Overlap Query Correctness):** Unit test interval logic:
    - Event 1: [10:00, 14:00]. Query 1: [09:00, 11:00] $\rightarrow$ Collision detected ($9 < 14 \land 11 > 10$).
    - Query 2: [13:00, 16:00] $\rightarrow$ Collision detected ($13 < 14 \land 16 > 10$).
    - Query 3: [14:00, 16:00] $\rightarrow$ No collision ($14 < 14$ is false).
    - Query 4: [08:00, 10:00] $\rightarrow$ No collision ($10 > 10$ is false).

---

### Sprint 3: Admin Review & Governance Engine (Weeks 5-6)
- **Scope:** College Admin review console; atomic transactional approval with re-validation of venue collisions; rejection workflow with mandatory remarks; proposal resubmission endpoint (`PUT /events/:id/resubmit`); user role management endpoint (`PATCH /admin/users/:id/role`); audit logging via `ApprovalLog`.
- **Deliverables:**
  - Admin proposal review controller (`approveProposalTransaction`).
  - Resubmit rejected proposal endpoint.
  - User promotion/demotion controller.
  - Frontend Pages: `AdminDashboard`, `ProposalReviewPage`, `UserRolePage`, `VenueManagementPage`.
- **Measurable Acceptance Criteria:**
  - [ ] Admins can review all pending proposals with visual conflict flags.
  - [ ] Approving a proposal transitions status to `APPROVED`, publishing it to the public feed.
  - [ ] Rejecting a proposal requires remarks, transitions status to `REJECTED`, and logs decision in `ApprovalLog`.
  - [ ] Organizer can view admin remarks, edit the rejected proposal, and resubmit it back to `PENDING_APPROVAL`.
  - [ ] Admin can promote a Student to Organizer.
- **Specific Security Test Cases:**
  - **SEC-09 (Concurrency-Safe Approval):** Create two pending proposals for the same venue and overlapping times. Simulate two admins simultaneously clicking "Approve". Verify using MongoDB transactions that exactly one approval succeeds with `200 OK`, while the other fails with `409 Conflict`.
  - **SEC-10 (Unauthorized Role Promotion):** As a Student or Organizer, send `PATCH /api/v1/admin/users/:id/role` with `{ role: "Organizer" }`. Verify response is `403 Forbidden`.

---

### Sprint 4: Registrations, QR Passes & Live Gate Scanner (Weeks 7-8)
- **Scope:** ACID MongoDB transactions for registration and seat reservations; compound unique index on `{ eventId: 1, studentId: 1 }`; re-registration handling; HMAC-SHA256 QR payload generation; student "My Passes" UI with flip card QR pass; in-browser camera QR scanner (`html5-qrcode`); atomic check-in (`findOneAndUpdate`); check-in time window validation; fallback manual check-in; attendee CSV export.
- **Deliverables:**
  - Registration service using `session.withTransaction`.
  - QR scanner verification controller and manual check-in.
  - Attendee roster and CSV exporter.
  - Frontend Pages: `MyTicketsPage`, `EventRosterPage`, `GateScannerPage`.
- **Measurable Acceptance Criteria:**
  - [ ] Verified students can register in 1 click; ticket pass with scannable QR is generated.
  - [ ] Students can cancel their registration before deadline; capacity decrements by 1.
  - [ ] Cancelled students can re-register; existing record is reactivated without MongoDB errors.
  - [ ] Organizers can scan QR passes using their phone camera; scan turnaround $< 800$ms.
  - [ ] Attendee roster updates in real time and exports cleanly to CSV.
- **Specific Security Test Cases:**
  - **SEC-11 (Registration Concurrency / Overbooking Defense):** Create an event with `maxCapacity = 5`. Send 50 concurrent registration requests simultaneously using `Promise.all`. Verify that exactly 5 registrations succeed (`201 Created`), 45 fail with `400 Capacity Exceeded`, and `event.registeredCount` is strictly 5.
  - **SEC-12 (QR Signature Forgery Test):** Generate a QR payload and alter the `studentRoll` or `eventId`. Send to `POST /registrations/events/:eventId/scan-qr`. Verify the server detects signature mismatch and returns `400 INVALID`.
  - **SEC-13 (Gate Check-In Time Window Test):** Attempt check-in 3 hours before `event.startDate - 60min`. Verify check-in is rejected with `400 INVALID (Outside check-in window)`.
  - **SEC-14 (Atomic Duplicate Check-In Test):** Send two simultaneous check-in requests for the same valid QR code. Verify exactly one returns `200 VALID` and the second returns `409 DUPLICATE` with previous check-in timestamp.
  - **SEC-15 (Unverified Email Gate):** Create an account without verifying email. Attempt `POST /registrations/events/:eventId`. Verify response is `403 Forbidden (Email verification required)`.

---

### Sprint 5: Analytics, Feedback, CI/CD Hardening & Deployment (Weeks 9-10)
- **Scope:** Post-event feedback submission restricted to verified attendees; institutional analytics aggregation pipelines; rate limiting; security response header audit; responsive UI polish; GitHub Actions CI pipeline; production deployment on Vercel, Render, and MongoDB Atlas.
- **Deliverables:**
  - Feedback controllers and aggregations.
  - Analytics overview endpoints.
  - GitHub Actions workflow (`.github/workflows/ci.yml`).
  - Production deployment configuration (`vercel.json`, Render build scripts).
  - Frontend Pages: `InstitutionalAnalyticsPage`, `FeedbackModal`.
- **Measurable Acceptance Criteria:**
  - [ ] Only attendees marked `ATTENDED` can submit ratings and reviews.
  - [ ] Aggregated analytics display correct attendance rates and category distributions.
  - [ ] CI/CD pipeline runs linter and unit tests on pull requests.
  - [ ] Application is deployed and operational on production URLs.
- **Specific Security Test Cases:**
  - **SEC-16 (Feedback Authorization):** A registered student who did not attend attempts `POST /feedback/events/:id`. Verify response is `403 Forbidden`.
  - **SEC-17 (Brute-Force Login Rate Limiting):** Send 6 consecutive invalid login requests within 1 minute. Verify 6th request is throttled with `429 Too Many Requests`.
  - **SEC-18 (Production Security Headers):** Inspect production API responses. Verify `Helmet` headers are active (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`).

---

## 4. Simplified Production Deployment Strategy

```
┌──────────────────────────────────────┐          ┌──────────────────────────────────────┐
│           FRONTEND TIER              │          │            BACKEND TIER              │
│  Vercel (React + Vite SPA)           │          │  Render (Node.js Web Service)        │
│  - Continuous deployment via GitHub  │          │  - Automated builds on push          │
│  - vercel.json SPA route rewrites    │          │  - Environment variables management  │
│  - Edge CDN distribution             │          │  - Native TLS termination            │
└──────────────────┬───────────────────┘          └──────────────────┬───────────────────┘
                   │                                                 │
                   │ HTTPS REST API Requests                         │ Mongoose Connection
                   └────────────────────────┬────────────────────────┘
                                            ▼
                            ┌──────────────────────────────────────┐
                            │           DATABASE TIER              │
                            │  MongoDB Atlas (M0 Free Tier)        │
                            │  - Multi-Document ACID Transactions  │
                            │  - Automated Daily Backups           │
                            │  - TLS Connection Security           │
                            └──────────────────────────────────────┘
```

### 4.1 Production Environment Variables Specification

**Backend (`server/.env`):**
```env
PORT=5000
NODE_ENV=production
CLIENT_URL=https://EventNest.vercel.app
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/EventNest?retryWrites=true&w=majority
JWT_ACCESS_SECRET=high_entropy_jwt_access_secret_key_minimum_64_chars_2026
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=high_entropy_jwt_refresh_secret_key_minimum_64_chars_2026
JWT_REFRESH_EXPIRES_IN=7d
QR_SECRET=hmac_signing_key_for_EventNest_qr_verification_2026
ALLOWED_EMAIL_DOMAINS=kiet.edu
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=300
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=EventNest.campus@gmail.com
SMTP_PASS=app_specific_password_here
```

**Frontend (`client/.env`):**
```env
VITE_API_BASE_URL=https://EventNest-api.onrender.com/api/v1
VITE_APP_NAME="EventNest — KIET Campus Events"
```

**`client/vercel.json` (SPA Routing Configuration):**
```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

---

## 5. Risk Management & Defensive Contingency Matrix

| Risk Scenario | Severity | Preventative Architecture & Mitigation |
| :--- | :---: | :--- |
| **Registration Stampede Overselling** | High | ACID MongoDB session transactions; atomic `$inc` updates; compound unique index on `{ eventId, studentId }`. |
| **Mobile Camera Access Blocked** | Medium | In-browser responsive permission dialogs; immediate fallback to manual Roll Number check-in. |
| **Stolen Refresh Token Cookie** | High | Refresh token rotation on every use; token reuse detection immediately purges all active sessions; SHA-256 hashed storage. |
| **Proposal Double-Booking Race Condition** | High | Simplified overlap query ($S_1 < E_2 \land E_1 > S_2$) executed inside transactional approval lock. |
| **Campus Network Latency at Venue Gate** | Medium | Lightweight JSON payloads (<100 bytes); sub-second atomic query execution; optimized compound indexes. |
