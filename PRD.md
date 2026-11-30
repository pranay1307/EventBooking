# Product Requirements Document (PRD)
## EventNest — Campus Event Management Platform for KIET Group of Institutions

**Document Version:** 1.1.0  
**Authors:** Senior Software Architect & Security Engineer  
**Target Environment:** Academic Campus Management (KIET Context — Decoupled Architecture)  
**Status:** Under Review (Awaiting Stakeholder Sign-Off)

---

## 1. Executive Summary & Problem Statement

### 1.1 Executive Summary
KIET Group of Institutions hosts hundreds of academic, technical, cultural, and sports events annually across its departments and student clubs (such as Innogeeks, E-Cell, DSC/GDG, and SAE). Currently, event discovery, room reservation, administrative approvals, registrations, attendance logging, and feedback collection are fragmented across WhatsApp groups, noticeboards, Google Forms, and manual paper rosters.

**EventNest** is a production-quality, role-governed web application designed to centralize the event lifecycle. Engineered as a high-impact SDE-1 portfolio project, it delivers clean separation of concerns, robust security boundaries, atomic registration transactions, and QR-based attendance verification without relying on inaccessible enterprise or proprietary campus infrastructure.

### 1.2 Institutional Context & Decoupling Strategy
- **Unverified Institutional Infrastructure:** EventNest does not assume direct access to internal college IT systems, internal LDAP directories, active college databases, or restricted campus SMTP relays.
- **Configurable Domain Validation:** User registration validates email domain format (configurable via `ALLOWED_EMAIL_DOMAINS`, defaulting to `@kiet.edu`), but email ownership is verified via independent cryptographic verification tokens sent over standard SMTP (or simulated in development).
- **Extensible Campus Seed Data:** Venues, departments, and club names reflect publicly known campus facilities (e.g., Auditorium Block A, KSAC Hall), but are treated as modular seed data that College Admins can update dynamically.

### 1.3 Core Problems Solved
1. **Unregulated Privilege Distribution:** In past manual setups, anyone could claim organizer rights. EventNest strictly limits public signup to the `Student` role and requires Admin authorization for `Organizer` elevation.
2. **Venue Conflicts & Double-Booking:** Overlapping auditorium requests are caught automatically using interval overlap detection before approval.
3. **Registration Overbooking & Race Conditions:** Eliminates overselling during peak fest launches using ACID MongoDB transactions.
4. **Attendance Impersonation & Gate Bottlenecks:** In-browser camera scanning verifies cryptographically signed QR passes in <1 second with atomic duplicate prevention.

---

## 2. Target Users, Personas & RBAC Hierarchy

### 2.1 Persona 1: Student (Attendee)
- **Eligibility:** Enrolled KIET student with verified college email.
- **Access Level:** Baseline role assigned automatically upon public registration.
- **Capabilities:**
  - Complete email ownership verification.
  - Browse approved public events with search, tags, and category filtering.
  - Register for open events (subject to capacity limits).
  - Access personal digital QR ticket passes.
  - Cancel registration prior to the registration deadline (with option to re-register while seats remain).
  - Submit event ratings and feedback once an event is marked `COMPLETED`.

### 2.2 Persona 2: Event Organizer (Club Lead / Faculty Coordinator)
- **Eligibility:** Student Club Lead or Faculty Coordinator promoted explicitly by a College Admin.
- **Access Level:** Elevated role (`Organizer`). Cannot be self-assigned during registration.
- **Capabilities:**
  - Create and save event proposals in `DRAFT` status.
  - Submit proposals for administrative approval (`PENDING_APPROVAL`).
  - Edit or delete proposals while in `DRAFT` or `PENDING_APPROVAL`.
  - Resubmit rejected proposals with revisions addressing Admin feedback (`REJECTED` $\rightarrow$ `PENDING_APPROVAL`).
  - View attendee rosters and export attendance CSVs for owned events only.
  - Access in-browser live QR gate scanner during the event check-in window.
  - Perform fallback manual check-in by university roll number.
  - Broadcast event announcements to registered attendees.

### 2.3 Persona 3: College Admin (Dean Student Welfare / HoD / Admin Cell)
- **Eligibility:** Institutional authorities. Initial Admin seeded securely via CLI environment variables (`ADMIN_EMAIL`, `ADMIN_PASSWORD`).
- **Access Level:** System administrator (`Admin`).
- **Capabilities:**
  - Review pending event proposals with automated venue conflict alerts.
  - Approve proposals (triggering status `APPROVED` and public feed publication) or Reject with mandatory feedback.
  - Manage user roles (promote verified `Student` $\rightarrow$ `Organizer` or revoke back to `Student`).
  - Manage campus venues (create, update amenities, toggle operational availability).
  - Override or cancel events in emergency circumstances.
  - Access institutional analytics (departmental turnout, attendance rates, category distribution).

---

## 3. Product Scope: MVP vs. Post-MVP Roadmap

To maintain engineering excellence without unnecessary enterprise complexity, features are cleanly partitioned:

| Module | Phase 1: Essential MVP | Phase 2: Post-MVP / Advanced Roadmap |
| :--- | :--- | :--- |
| **Authentication** | Public signup restricted to `Student`; email ownership verification via token; secure CLI Admin seeder; JWT dual-token with rotation; bcrypt password hashing; session revocation. | KIET Google Workspace OAuth2 SSO; biometric/passkey login; SMS OTP recovery. |
| **User Governance** | Admin promotion of Student to Organizer; account activation/deactivation toggle. | Multi-tier club hierarchies; sub-organizer volunteer invitation links. |
| **Event Proposal** | Multi-status state machine (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `ONGOING`, `COMPLETED`, `CANCELLED`); proposal editing & rejected resubmission; resource ownership guards. | Multi-stage sequential approvals (Faculty $\rightarrow$ HoD $\rightarrow$ DSW); external speaker clearance workflows. |
| **Venue Scheduling** | Simplified interval collision query ($S_1 < E_2 \land E_1 > S_2$); concurrency-safe approval lock; venue CRUD. | Interactive 3D campus seat maps; equipment loan request tracking. |
| **Registration** | ACID MongoDB transactions for seat reservations; capacity capping; unique passes; cancellation with re-registration support. | Waitlisting with automated queue promotion; paid fest ticketing via Razorpay/Stripe; team registrations. |
| **Gate Check-In** | In-browser camera QR scanner (`html5-qrcode`); HMAC pass signing; atomic check-in; duplicate detection; time-window validation; roll number manual fallback. | Offline scanner PWA mode with local IndexedDB sync; geofenced self check-in via mobile GPS. |
| **Feedback & Alerts** | In-app notification center; 1-to-5 star rating and comments for verified attendees; CSV roster download. | Dynamic PDF certificate generation with digital signature validation; automated WhatsApp/SMS alerts. |
| **Analytics** | Organizer event turnout metrics; Admin aggregate department participation charts. | NAAC/NIRF accreditation automated report generator; real-time check-in velocity heatmaps. |

---

## 4. User Journeys & Core Workflows

### 4.1 Student Registration & Email Verification Journey
```
[Fill Signup Form (Role forced to Student)] ──► Account created (isEmailVerified: false)
                                                         │
                                                         ▼
                                       [Verification Token dispatched to Email]
                                                         │
                                                         ▼
[User clicks verification link / enters token] ──► [Account marked isEmailVerified: true]
                                                         │
                                                         ▼
                                       [Full Access to Event Registration]
```

### 4.2 Event Proposal, Review & Resubmission Lifecycle
```
[Organizer creates Proposal] ──► Status: DRAFT
                                      │
                                      ▼
                        [Submit for Review] ──► Status: PENDING_APPROVAL
                                      │
                                      ├──────────────────────────────┐
                                      ▼                              ▼
                              [Admin Approves]               [Admin Rejects]
                                      │                              │
                                      ▼                              ▼
                               Status: APPROVED               Status: REJECTED
                                      │                        (Remarks logged)
                                      │                              │
                                      │               [Organizer reviews remarks,
                                      │                edits proposal & resubmits]
                                      │                              │
                                      │                              ▼
                                      │                     Status: PENDING_APPROVAL
                                      ▼
             [Start Date Arrives] ──► Status: ONGOING
                                      │
             [End Date Passes]    ──► Status: COMPLETED
```

### 4.3 Atomic Ticket Registration & Cancellation Flow
```
[Student clicks "Register"] ──► Start MongoDB Session Transaction
                                      │
                                      ▼
                     [Verify Event is APPROVED & not past deadline]
                     [Check registeredCount < maxCapacity]
                                      │
                                      ├─► (Capacity Exceeded) ──► Abort & Return 400
                                      ▼
                     [Check existing registration for user]
                     ├─► Exists & REGISTERED ──► Abort & Return 409
                     ├─► Exists & CANCELLED  ──► Update status back to REGISTERED
                     └─► None Exists         ──► Create new Registration doc
                                      │
                                      ▼
                     [Atomic $inc: registeredCount by +1]
                     [Generate HMAC QR payload]
                                      │
                                      ▼
                           [Commit Transaction]
                                      │
                                      ▼
                         [Pass Available in "My Passes"]
```

### 4.4 Live Gate Check-in Verification Workflow
```
[Organizer opens Camera Scanner during Check-in Window]
                         │
                         ▼
             [Scan Student QR Code]
                         │
                         ▼
        [Verify HMAC Signature matches payload]
                         │
        [Check Event ID matches active scanner event]
                         │
        [Check Current Time is within Check-in Window]
                         │
                         ▼
   [Execute Atomic Check-in: findOneAndUpdate where status: 'REGISTERED']
                         │
        ├─► Matched & Updated ──► Status: 200 VALID (Green Alert + Attendee info)
        ├─► Already ATTENDED  ──► Status: 409 DUPLICATE (Yellow Alert + Previous check-in time)
        └─► Not Found/Invalid ──► Status: 400 INVALID (Red Alert)
```

---

## 5. Functional Requirements Specification (FRS)

### Module 1: Identity, Auth & Privilege Protection (AUTH)
- **AUTH-01 (Privilege Escalation Defense):** Public registration strictly sets `role = 'Student'` regardless of any client-supplied input. Organizer roles can only be granted by an authenticated Admin.
- **AUTH-02 (Admin Bootstrapping):** Initial system Admin must be created using a protected server-side CLI script (`npm run seed:admin`) reading `ADMIN_EMAIL` and `ADMIN_PASSWORD` from environment variables.
- **AUTH-03 (6-Digit Email OTP Verification):** Registration generates a cryptographically random 6-digit numeric OTP (`crypto.randomInt(0, 1000000).toString().padStart(6, '0')`) stored as an HMAC-SHA256 digest bound to `OTP_SECRET` and challenge ID, expiring in 5 minutes with a 5-attempt limit and 60-second resend cooldown. Unverified accounts are blocked from logging in (`403`) or registering for events until verified (`isEmailVerified === true`).
- **AUTH-04 (Session Model & Token Rotation):** Login issues a 15-minute JWT Access Token bound to a Session ID (`sid`) and a 7-day (`REFRESH_TOKEN_EXPIRES_IN`) Refresh Token stored exclusively in MongoDB `Session` documents as a SHA-256 hash. Refreshing rotates both tokens atomically and handles concurrent requests cleanly within a 5-second grace window.
- **AUTH-05 (Token Reuse Detection):** If an already-consumed refresh token is replayed after the grace window, the entire session family for that user is immediately revoked, invalidating both refresh and active access tokens.
- **AUTH-06 (Session Revocation):** User logout, password resets/changes, or account suspensions immediately revoke active `Session` records and clear the `refreshToken` cookie.

### Module 2: Event Proposal & Resource Ownership (EVM)
- **EVM-01 (Proposal Lifecycle):** Events adhere to a strict state machine: `DRAFT` $\rightarrow$ `PENDING_APPROVAL` $\rightarrow$ `APPROVED` $\rightarrow$ `ONGOING` $\rightarrow$ `COMPLETED` or `CANCELLED`. A dedicated endpoint `PATCH /api/v1/events/:id/submit` transitions a `DRAFT` event into `PENDING_APPROVAL`.
- **EVM-02 (Ownership Enforcement):** Only the creator organizer (`organizerRef === req.user._id`) or an Admin can view drafts, modify, cancel, submit for approval, or view participant rosters for an event.
- **EVM-03 (Proposal Resubmission):** Organizers can update a `REJECTED` proposal to address admin feedback and transition it back to `PENDING_APPROVAL`.
- **EVM-04 (Visibility Protection):** Public discovery and detail endpoints strictly return events with status `APPROVED`, `ONGOING`, or `COMPLETED`. Non-approved events return `404 Not Found` to unprivileged students or anonymous users.
- **EVM-05 (Announcements):** Organizers can broadcast announcements for approved events, dispatching notifications to all registered students.

### Module 3: Admin Review & Venue Governance (ADM)
- **ADM-01 (Concurrency-Safe Approval):** Admin approval must verify venue availability inside an atomic operation or transaction to prevent simultaneous approval of conflicting events.
- **ADM-02 (Simplified Overlap Logic):** A venue collision between requested interval $[S_{\text{new}}, E_{\text{new}}]$ and existing booking $[S_{\text{exist}}, E_{\text{exist}}]$ occurs if and only if:
  $$S_{\text{new}} < E_{\text{exist}} \quad \text{AND} \quad E_{\text{new}} > S_{\text{exist}}$$
- **ADM-03 (Role Management):** Admin can promote any verified student to Organizer or demote an Organizer back to Student via `PATCH /api/v1/admin/users/:id/role`.
- **ADM-04 (Audit Logging):** Every proposal approval or rejection creates an immutable `ApprovalLog` recording the Admin ID, decision, timestamp, and mandatory remarks on rejection.

### Module 4: Registration & Concurrency Engine (REG)
- **REG-01 (ACID Transactions):** Registrations, cancellations, and capacity updates must execute within a MongoDB session transaction (`session.withTransaction`).
- **REG-02 (Re-Registration Support):** If a student cancels a registration, their record status becomes `CANCELLED`. If they re-register prior to the deadline and seats remain, the existing document is updated to `REGISTERED` within the transaction, preserving data integrity without violating uniqueness constraints.
- **REG-03 (Cryptographic QR Signing):** QR payload includes `registrationId`, `eventId`, `studentRollNo`, and an HMAC-SHA256 signature calculated with `QR_SECRET`.

### Module 5: Gate Check-in & Scanner (CHK)
- **CHK-01 (Check-in Window Validation):** Check-in is permitted only during the active attendance window (from 60 minutes prior to `startDate` through `endDate`).
- **CHK-02 (Atomic Check-in):** Check-in executes an atomic `findOneAndUpdate` matching `_id: regId`, `eventId`, and `status: 'REGISTERED'`.
- **CHK-03 (Feedback States):**
  - If updated: Returns `200 OK` (`VALID`).
  - If already marked `ATTENDED`: Returns `409 Conflict` (`DUPLICATE`) with timestamp.
  - If signature invalid or mismatch: Returns `400 Bad Request` (`INVALID`).
- **CHK-04 (Fallback):** Manual check-in by student roll number is available if mobile camera scanning fails.

### Module 6: Feedback & Notifications (NOTIF)
- **NOTIF-01:** Students marked `ATTENDED` can submit 1-to-5 star ratings and reviews once the event reaches `COMPLETED` status.
- **NOTIF-02:** Notifications alert users on proposal approvals/rejections, registration confirmations, check-ins, and organizer announcements.

---

## 6. Non-Functional Requirements (NFRs)

- **Performance:** P95 response time $< 250$ms for general reads; $< 400$ms for transactional registrations on Render/Atlas free or starter tiers.
- **QR Scan Throughput:** Gate scanner turnaround $< 800$ms to prevent venue entrance bottlenecks.
- **Security:**
  - Zero privilege escalation vulnerabilities.
  - Strict HTTPS enforcement.
  - Rate limiting: 5 auth attempts / 15m; 30 registrations / minute per IP.
  - Cookie security: `httpOnly: true`, `secure: true` (in production), `sameSite: 'lax'`, scoped `path: '/api/v1/auth'`.
- **Reliability:** Graceful error handling with descriptive user messages; transactions automatically aborted on failure.
- **Accessibility:** Fully responsive across mobile viewports (360px+) with WCAG 2.1 AA contrast compliance.

---

## 7. Frontend Page Inventory & Route Access

| Route | Page | Roles | Protection / Guards |
| :--- | :--- | :--- | :--- |
| `/` | Landing / Hero Page | Public | Publicly accessible |
| `/events` | Event Directory | Public | Shows only `APPROVED` & `ONGOING` events |
| `/events/:id` | Event Details | Public | Shows only published events (or owned draft for owner) |
| `/login` | User Login | Public Only | Redirects to dashboard if already authenticated |
| `/register` | User Signup | Public Only | Forced role = Student |
| `/verify-email` | Email Verification Page | Public | Accepts token via query param |
| `/profile` | Profile & Password | Authenticated | Any logged-in user |
| `/student/dashboard` | Student Dashboard | Student | `RoleGuard(['Student'])` |
| `/student/passes` | My Event Passes | Student | Shows registered & attended passes |
| `/organizer/dashboard` | Organizer Dashboard | Organizer, Admin | `RoleGuard(['Organizer', 'Admin'])` |
| `/organizer/events/new` | Create Proposal | Organizer, Admin | `RoleGuard(['Organizer', 'Admin'])` |
| `/organizer/events/:id/edit` | Edit / Resubmit Proposal | Organizer (Owner), Admin | Owner check enforced |
| `/organizer/events/:id/roster` | Attendee Roster & Export | Organizer (Owner), Admin | Owner check enforced |
| `/organizer/events/:id/scanner` | Camera Gate Scanner | Organizer (Owner), Admin | Owner check enforced; checks active window |
| `/admin/dashboard` | Admin Dashboard | Admin | `RoleGuard(['Admin'])` |
| `/admin/proposals` | Proposal Review Desk | Admin | Approvals & conflict alerts |
| `/admin/venues` | Campus Venues Manager | Admin | Venue CRUD & status toggles |
| `/admin/users` | User & Role Management | Admin | Promotion of Students to Organizers |
