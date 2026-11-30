# System Architecture & Technical Design Document
## EventNext — Campus Event Management Platform for KIET Group of Institutions

**Document Version:** 1.1.0  
**Authors:** Senior Software Architect & Security Engineer  
**Target Portfolio Profile:** SDE-1 Production-Grade Full-Stack Showcase  
**Status:** Under Review (Awaiting Stakeholder Sign-Off)

---

## 1. High-Level Architectural Overview

EventNext is structured as a decoupled, multi-tier Client-Server architecture operating over a stateless RESTful HTTP interface. It follows a clean monolithic MVC + Service pattern in Node.js/Express, paired with a React 18 Single Page Application (SPA) bundled via Vite.

The architecture emphasizes **engineering rigor suitable for an SDE-1 portfolio project**: strict privilege controls, cryptographic token security, ACID transactions for concurrency safety, and clean separation of concerns, while intentionally avoiding unnecessary enterprise complexities like microservices or distributed queues.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             CLIENT TIER (BROWSER)                           │
│  React 18 SPA (Vite) + Tailwind CSS + Axios Interceptors                    │
│  ├── Student UI (Discovery, QR Passes, Feedback)                           │
│  ├── Organizer UI (Proposal Studio, Attendee Roster, Camera QR Scanner)     │
│  └── Admin UI (Approval Desk, Venue Conflict Inspector, User Role Manager)  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTPS / REST (JSON)
                                       │ Authorization: Bearer <Access_Token>
                                       │ Cookie: refreshToken=<Hashed_Token> (HttpOnly)
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                    API GATEWAY / MIDDLEWARE PIPELINE                        │
│  ├── Helmet (Security Headers) & Strict CORS Policy                         │
│  ├── Rate Limiters (Auth: 5/15m, Global: 300/15m)                           │
│  ├── JSON Body Parser & Sanitization                                        │
│  ├── `verifyToken` (JWT Access Token Guard)                                 │
│  ├── `requireVerifiedEmail` (Gate for event registration)                   │
│  ├── `authorizeRoles('Student', 'Organizer', 'Admin')`                      │
│  └── `checkEventOwnership` (Enforces IDOR defense on Organizer APIs)        │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                APPLICATION / BUSINESS LOGIC LAYER (MVC + SERVICE)           │
│  ├── Controllers (Input Extraction, HTTP Mapping, Standard JSON Envelopes)  │
│  └── Services (Domain Logic & Persistence Coordination):                    │
│       ├── AuthService (Bcrypt, JWT Signing, Refresh Token Rotation)         │
│       ├── EmailService (Crypto Verification Tokens, SMTP/Nodemailer)        │
│       ├── EventService (Lifecycle State Machine, Proposal Resubmissions)    │
│       ├── VenueService (Simplified Interval Overlap Detection)              │
│       ├── RegistrationService (ACID MongoDB Session Transactions)           │
│       └── QRScannerService (HMAC-SHA256 Signing & Atomic Check-in)          │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Mongoose ODM 8.x
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                            DATA PERSISTENCE TIER                            │
│  MongoDB Atlas (Replica Set with Multi-Document ACID Transactions)          │
│  ├── Collections: Users, Venues, Events, Registrations, Logs, Feedback      │
│  ├── Compound Unique Index on { eventId: 1, studentId: 1 }                  │
│  └── Transactional Sessions for Seat Reservations & Venue Approvals        │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Pinned & Compatible Dependency Matrix

To ensure absolute build stability and zero peer dependency conflicts:

### Backend Dependencies (`server/package.json`) — ES Modules (`"type": "module"`)
| Package | Version | Justification |
| :--- | :--- | :--- |
| `node` | `>=20.15.0 LTS` | Active LTS version with native fetch and crypto support. |
| `express` | `^4.19.2` | Battle-tested, secure HTTP routing engine. |
| `mongoose` | `^8.5.2` | Compatible with MongoDB 6/7; robust transaction and schema support. |
| `jsonwebtoken` | `^9.0.2` | RFC 7519 compliant JWT generation and verification. |
| `bcryptjs` | `^2.4.3` | Pure JavaScript implementation of bcrypt; eliminates native C++ build hurdles on Windows/Linux deployment. |
| `cors` | `^2.8.5` | Cross-Origin Resource Sharing middleware. |
| `helmet` | `^7.1.0` | Comprehensive HTTP security response headers. |
| `express-rate-limit`| `^7.4.0` | Anti-abuse and brute-force mitigation. |
| `cookie-parser`| `^1.4.6` | Secure cookie parsing for HttpOnly refresh tokens. |
| `nodemailer` | `^6.9.14` | Reliable email delivery for email verification and notifications. |
| `dotenv` | `^16.4.5` | Environment variable management. |

### Frontend Dependencies (`client/package.json`) — ES Modules (`"type": "module"`)
| Package | Version | Justification |
| :--- | :--- | :--- |
| `react` | `^18.3.1` | Production release of React 18. |
| `react-dom` | `^18.3.1` | Concurrent DOM renderer. |
| `vite` | `^5.4.1` | High-speed frontend tooling and Rollup bundler. |
| `react-router-dom` | `^6.26.0` | Client-side routing with nested layout and guard support. |
| `axios` | `^1.7.4` | Promise-based HTTP client with request/response interceptors. |
| `tailwindcss` | `^3.4.10` | Utility-first responsive styling. |
| `motion` | `^11.3.28` | Motion for React (formerly Framer Motion) for fluid UI transitions and modals. |
| `lucide-react` | `^0.428.0` | Tree-shakeable SVG icon set. |
| `qrcode.react` | `^3.1.0` | High-performance SVG/Canvas QR code rendering for student passes. |
| `html5-qrcode` | `^2.3.8` | In-browser camera QR code decoding across mobile and desktop. |

---

## 3. Security Architecture & Threat Defenses

### 3.1 Privilege Escalation Prevention
- **Strict Role Assignment on Registration:**
  In `authController.register`, the user's role is hardcoded on the server:
  ```javascript
  // Any client-supplied req.body.role is completely ignored
  const newUser = await User.create({
    fullName: req.body.fullName,
    email: req.body.email.toLowerCase(),
    password: hashedPassword,
    role: 'Student', // IMMUTABLE AT SIGNUP
    universityRollNo: req.body.universityRollNo,
    department: req.body.department,
    year: req.body.year,
    phoneNumber: req.body.phoneNumber
  });
  ```
- **Admin-Only Role Elevation:**
  Only an authenticated Admin can promote a user to `Organizer` via `PATCH /api/v1/admin/users/:id/role`.
- **Secure Admin Bootstrapping:**
  The initial College Admin account cannot be created via the web API. It is bootstrapped exclusively through a standalone CLI script:
  ```bash
  npm run seed:admin
  ```
  This script reads `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` directly from environment variables, hashes the password with bcrypt, and idempotently upserts the Admin record with `role: 'Admin'`.

### 3.2 Email Ownership Verification Flow
Because institutional infrastructure is decoupled and unverified:
1. Upon registration, the server generates a cryptographically secure random token:
   ```javascript
   const verificationToken = crypto.randomBytes(32).toString('hex');
   const verificationTokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
   user.emailVerificationToken = verificationTokenHash;
   user.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
   ```
2. The unhashed `verificationToken` is emailed to the user as a link:
   `https://eventnext.kiet.edu/verify-email?token=<verificationToken>`
3. In local development or testing environments, `nodemailer` logs the verification URL to the console (or uses an Ethereal test inbox).
4. A dedicated middleware `requireVerifiedEmail` blocks event registration until `user.isEmailVerified === true`.

### 3.3 Refresh Token Rotation, Hashed Storage & Session Revocation
To mitigate the risk of token theft or XSS leakage:
```
[Client Login / Refresh] 
         │
         ▼
[Generate random Refresh Token: crypto.randomBytes(40).toString('hex')]
         │
         ▼
[Compute SHA-256 Hash of Refresh Token] ──► Save in MongoDB: user.refreshTokenHash
         │
         ▼
[Send raw Refresh Token in HttpOnly, SameSite=Lax, Secure Cookie]
```

- **Rotation on Use:** Every time `/api/v1/auth/refresh-token` is invoked, the presented refresh token is verified against `user.refreshTokenHash`. If valid, a new refresh token is generated, hashed, saved, and returned in the cookie, invalidating the old one.
- **Reuse / Theft Detection:** If an incoming refresh token's hash does not match `user.refreshTokenHash` but matches a recently invalidated token, the server assumes token theft has occurred, wipes `user.refreshTokenHash = null`, and forces immediate re-authentication across all devices.
- **Solving Cross-Site Cookies between Vercel & Render via Same-Origin API Proxy:**
  When the client is hosted on Vercel (`*.vercel.app`) and the API backend on Render (`*.onrender.com`), browsers treat them as cross-site (different eTLD+1), which causes browsers like Safari and Brave to block `SameSite=Lax` cookies or reject third-party cookies.
  To solve this cleanly without domain mismatches:
  1. In local development: Vite reverse proxy maps `/api` to `http://localhost:5000/api`.
  2. In production: `client/vercel.json` defines a reverse proxy rewrite:
     ```json
     {
       "rewrites": [
         { "source": "/api/:path*", "destination": "https://eventnext-api.onrender.com/api/:path*" },
         { "source": "/(.*)", "destination": "/index.html" }
       ]
     }
     ```
  3. Consequently, from the browser's perspective, API requests are **100% same-origin** (`https://eventnext.vercel.app/api/...`), allowing standard first-party `SameSite=Lax` cookies to persist reliably.
  4. **Explicit CSRF Defense:** All Axios client requests pass a custom header `X-Requested-With: XMLHttpRequest` or `X-Client-App: EventNext`. State-mutating API requests reject requests missing this header when cookie authentication is active.
- **Immediate Enforcement of Role Changes & Suspensions:**
  JWT access tokens are stateless, which can cause a delay if an admin deactivates a malicious account or demotes an organizer. In EventNext, `verifyToken` middleware performs a lightweight indexed database projection:
  ```javascript
  const user = await User.findById(decoded.id).select('role isActive isEmailVerified');
  if (!user || !user.isActive) {
    return next(new AppError('Your account has been suspended or deleted. Please contact admin.', 401));
  }
  req.user = user; // Instantly reflects current database role
  ```
  This guarantees that account suspensions and role demotions take effect on the **very next HTTP request**, without waiting for the 15-minute access token to expire.
- **Session Revocation & Password Recovery:**
  - On `/api/v1/auth/logout`: Clears the cookie and sets `user.refreshTokenHash = null`.
  - On password change or account suspension: Invalidation of `refreshTokenHash` terminates all existing sessions.
  - *Password Recovery Policy:* Explicitly deferred to Phase 2 (Post-MVP) to prioritize core campus event scheduling and ticketing flows. In Phase 1, password changes are supported via `/api/v1/auth/change-password` for authenticated sessions, and admin accounts can reset user credentials directly via CLI seeder if needed.

### 3.4 Resource Ownership Protection (IDOR Defense)
Organizers must not be able to modify, view rosters, or scan passes for events hosted by other clubs.
A dedicated middleware `checkEventOwnership` is enforced across all organizer endpoints:
```javascript
export const checkEventOwnership = async (req, res, next) => {
  const event = await Event.findById(req.params.id || req.params.eventId);
  if (!event) return next(new AppError('Event not found', 404));

  // Admins bypass ownership checks for institutional supervision
  if (req.user.role === 'Admin') {
    req.event = event;
    return next();
  }

  if (event.organizerRef.toString() !== req.user._id.toString()) {
    return next(new AppError('Forbidden: You do not own this event proposal', 403));
  }

  req.event = event;
  next();
};
```

### 3.5 Proposal Visibility Guard
Draft, pending, and rejected event proposals must never be leaked to students or the public:
- In `GET /api/v1/events` (Public list): Automatically adds `{ status: { $in: ['APPROVED', 'ONGOING', 'COMPLETED'] } }` to the query.
- In `GET /api/v1/events/:id` (Single event): If the retrieved event's status is not `APPROVED`, `ONGOING`, or `COMPLETED`, access is denied (`404 Not Found`) unless `req.user` is the creator Organizer or an Admin.

---

## 4. Concurrency & Transactional Architecture

### 4.1 ACID MongoDB Transactions for Event Registrations
To prevent overselling and capacity discrepancies during high-traffic registration rushes, seat reservation and cancellation use Mongoose multi-document transactions:

```javascript
export const registerForEvent = async (userId, eventId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const event = await Event.findById(eventId).session(session);
    if (!event) throw new AppError('Event not found', 404);

    if (event.status !== 'APPROVED') {
      throw new AppError('Event is not open for registration', 400);
    }

    if (new Date() > new Date(event.registrationDeadline)) {
      throw new AppError('Registration deadline has passed', 400);
    }

    if (event.registeredCount >= event.maxCapacity) {
      throw new AppError('Event is at full capacity', 400);
    }

    // Check existing registration
    let registration = await Registration.findOne({ eventId, studentId: userId }).session(session);

    if (registration) {
      if (registration.status === 'REGISTERED') {
        throw new AppError('You are already registered for this event', 409);
      }
      if (registration.status === 'ATTENDED') {
        throw new AppError('You have already attended this event', 400);
      }
      // Re-registration flow: Reactivate previously cancelled ticket
      registration.status = 'REGISTERED';
      registration.registeredAt = new Date();
      await registration.save({ session });
    } else {
      // First-time registration
      const ticketNumber = generateTicketNumber(event.slug);
      const qrHash = generateQRHash(ticketNumber, eventId, userId);

      registration = new Registration({
        eventId,
        studentId: userId,
        ticketNumber,
        qrVerificationHash: qrHash,
        status: 'REGISTERED'
      });
      await registration.save({ session });
    }

    // Atomically increment registered count
    event.registeredCount += 1;
    await event.save({ session });

    await session.commitTransaction();
    return registration;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};
```

### 4.2 Simplified & Concurrency-Safe Venue Overlap Detection with `bookingVersion`
Two time intervals $[S_1, E_1]$ and $[S_2, E_2]$ overlap if and only if:
$$S_1 < E_2 \quad \text{AND} \quad E_1 > S_2$$

This simplifies the MongoDB query to a clean 2-condition filter:
```javascript
export const checkVenueOverlap = async (venueId, startDate, endDate, excludeEventId = null, session = null) => {
  const query = {
    venueRef: venueId,
    status: { $in: ['APPROVED', 'ONGOING'] },
    startDate: { $lt: endDate },
    endDate: { $gt: startDate }
  };

  if (excludeEventId) {
    query._id = { $ne: excludeEventId };
  }

  const conflictingEvent = await Event.findOne(query)
    .session(session)
    .select('title startDate endDate');
  return conflictingEvent;
};
```

**Optimistic Concurrency Control (OCC) via `Venue.bookingVersion`:**
To eliminate race conditions when multiple administrators approve events simultaneously:
1. Every `Venue` record maintains an integer field `bookingVersion` (starting at 0).
2. When an Admin approves a proposal, inside `session.withTransaction()`:
   - The system checks `checkVenueOverlap`.
   - The system atomically increments the venue's `bookingVersion`:
     ```javascript
     const venue = await Venue.findOneAndUpdate(
       { _id: event.venueRef, bookingVersion: currentVenueVersion },
       { $inc: { bookingVersion: 1 } },
       { session, new: true }
     );
     if (!venue) {
       throw new AppError('Concurrent venue modification detected. Please re-check venue availability and retry.', 409);
     }
     ```
   - The event status is transitioned to `APPROVED`.
   - If any step fails or another admin updated the venue concurrently, `withTransaction()` automatically handles retries or cleanly aborts with `409 Conflict`.

### 4.3 Standardized `session.withTransaction()` Execution Pattern
All multi-document operations (registration creation, cancellation, and venue approvals) are executed using Mongoose's standardized `withTransaction()` wrapper:
```javascript
export const executeInTransaction = async (workFn) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    }, {
      readPreference: 'primary',
      readConcern: { level: 'local' },
      writeConcern: { w: 'majority' }
    });
    return result;
  } finally {
    await session.endSession();
  }
};
```
This pattern automatically handles MongoDB `TransientTransactionError` and `UnknownTransactionCommitResult` retries natively.

### 4.4 Atomic QR Gate Check-in Pipeline (5-Point Security Check)
Check-ins must be instantaneous, duplicate-proof, and time-validated across 5 distinct verification dimensions:
1. **Event State Check:** Verify event status is `APPROVED` or `ONGOING`.
2. **Event Identity Match:** Verify the scanned ticket's `eventId` strictly matches the active scanner's `eventId`.
3. **Time-Window Check:** Verify `currentTime >= event.startDate - 60min` and `currentTime <= event.endDate`.
4. **Authenticity Signature Check:** Recompute HMAC-SHA256 signature using `QR_SECRET`; reject if tampered.
5. **Attendee Identity & Prior Attendance Check:** Execute atomic `findOneAndUpdate` matching `status: 'REGISTERED'`. Return populated attendee details (`fullName`, `universityRollNo`, `department`) on success; flag `DUPLICATE` with timestamp if already `ATTENDED`.
   ```javascript
   const updatedRegistration = await Registration.findOneAndUpdate(
     {
       _id: regId,
       eventId: eventId,
       status: 'REGISTERED' // ATOMIC GUARD: Must be currently REGISTERED
     },
     {
       status: 'ATTENDED',
       checkedInAt: new Date(),
       checkedInBy: organizerUserId
     },
     { new: true }
   ).populate('studentId', 'fullName universityRollNo department');

   if (!updatedRegistration) {
     // Check why it failed
     const existing = await Registration.findOne({ _id: regId, eventId });
     if (!existing) return res.status(400).json({ success: false, status: 'INVALID', message: 'Ticket not found' });
     if (existing.status === 'ATTENDED') {
       return res.status(409).json({
         success: false,
         status: 'DUPLICATE',
         message: `Pass already checked in at ${existing.checkedInAt.toLocaleTimeString()}`,
         attendee: existing.studentId
       });
     }
     if (existing.status === 'CANCELLED') {
       return res.status(400).json({ success: false, status: 'INVALID', message: 'This registration was cancelled' });
     }
   }

   return res.status(200).json({
     success: true,
     status: 'VALID',
     message: 'Check-in successful',
     attendee: updatedRegistration.studentId
   });
   ```

---

## 5. Frontend Architecture & State Management

### 5.1 Component Structure
- **Layout Guards:**
  - `<ProtectedRoute>`: Verifies JWT access token in `AuthContext`; redirects to `/login` if unauthenticated.
  - `<RoleGuard allowedRoles={['Organizer', 'Admin']}>`: Verifies role; redirects to `/unauthorized` if forbidden.
- **State Management:**
  - `AuthContext`: Manages current user object, access token in memory, and authentication states (`login`, `logout`, `refreshProfile`).
  - `ToastContext`: Displays global floating notifications.
- **Axios Configuration (`src/services/api.js`):**
  - **Request Interceptor:** Injects `Authorization: Bearer ${accessToken}` from in-memory context.
  - **Response Interceptor:** Intercepts `401 Unauthorized` errors. Attempts a single call to `/api/v1/auth/refresh-token` (which sends the HttpOnly cookie), updates in-memory token, and replays failed requests. If refresh fails, logs the user out.

---

## 6. Project Directory & Folder Structure

```
EventNest/
├── client/                               # Frontend (React 18 + Vite)
│   ├── public/                           # Static favicon and campus assets
│   ├── src/
│   │   ├── assets/                       # SVG icons and placeholders
│   │   ├── components/                   # Modular UI components
│   │   │   ├── common/                   # Button, Input, Modal, Badge, Toast, Spinner
│   │   │   ├── layout/                   # Navbar, Sidebar, Footer, PublicLayout, DashboardLayout
│   │   │   ├── events/                   # EventCard, EventGrid, EventFilters, ProposalForm
│   │   │   └── scanner/                  # CameraScannerView, ScanFeedbackModal
│   │   ├── context/                      # AuthContext.jsx, ToastContext.jsx
│   │   ├── hooks/                        # useAuth.js, useToast.js, useScanner.js
│   │   ├── pages/                        # Page-level route views
│   │   │   ├── public/                   # HomePage, EventDirectoryPage, EventDetailPage, LoginPage, RegisterPage, VerifyEmailPage
│   │   │   ├── student/                  # StudentDashboard, MyTicketsPage
│   │   │   ├── organizer/                # OrganizerDashboard, CreateProposalPage, EditProposalPage, EventRosterPage, GateScannerPage
│   │   │   ├── admin/                    # AdminDashboard, ProposalReviewPage, VenueManagementPage, UserRolePage
│   │   │   └── shared/                   # ProfilePage, NotFoundPage, UnauthorizedPage
│   │   ├── routes/                       # AppRoutes.jsx, ProtectedRoute.jsx, RoleGuard.jsx
│   │   ├── services/                     # api.js, authService.js, eventService.js, registrationService.js, venueService.js, adminService.js
│   │   ├── utils/                        # dateFormatter.js, validators.js, constants.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── vercel.json                       # SPA route rewrite for Vercel
│
├── server/                               # Backend (Node.js + Express)
│   ├── src/
│   │   ├── config/                       # db.js, environment.js, constants.js
│   │   ├── controllers/                  # authController.js, eventController.js, registrationController.js, venueController.js, adminController.js, userController.js, feedbackController.js
│   │   ├── middlewares/                  # authMiddleware.js, roleMiddleware.js, ownershipMiddleware.js, errorMiddleware.js, rateLimiter.js
│   │   ├── models/                       # User.js, Venue.js, Event.js, Registration.js, ApprovalLog.js, Feedback.js, Notification.js
│   │   ├── routes/                       # index.js, authRoutes.js, eventRoutes.js, registrationRoutes.js, venueRoutes.js, adminRoutes.js, userRoutes.js, feedbackRoutes.js
│   │   ├── services/                     # authService.js, emailService.js, eventService.js, venueService.js, registrationService.js, qrService.js
│   │   ├── utils/                        # appError.js, catchAsync.js, seeder.js (CLI Admin Bootstrapper), logger.js
│   │   ├── app.js                        # Express app pipeline
│   │   └── server.js                     # HTTP server startup
│   ├── package.json
│   └── .env.example
│
├── .github/
│   └── workflows/
│       └── ci.yml                        # GitHub Actions Lint & Test Pipeline
├── .gitignore
└── README.md
```

---

## 7. Simplified Production Deployment Strategy

```
┌─────────────────────────────────┐           ┌─────────────────────────────────┐
│     FRONTEND HOSTING            │           │     BACKEND HOSTING             │
│  Vercel (React + Vite SPA)      │           │  Render (Node.js Web Service)   │
│  - Continuous deploy via GitHub │           │  - Automated builds on git push │
│  - vercel.json SPA rewrite      │           │  - Environment variables config │
└────────────────┬────────────────┘           └────────────────┬────────────────┘
                 │                                             │
                 │ HTTPS REST (JSON)                           │ Mongoose Connection
                 └───────────────────────┬─────────────────────┘
                                         ▼
                         ┌─────────────────────────────────┐
                         │      DATABASE CLUSTER           │
                         │  MongoDB Atlas (M0 Free Tier)   │
                         │  - Multi-Document Transactions  │
                         │  - Automated Daily Snapshots    │
                         │  - Encrypted Storage            │
                         └─────────────────────────────────┘
```

- **Frontend on Vercel:** Pointed to `/client` root directory, build command `npm run build`, output directory `dist`. Includes `vercel.json` rewrites (`{ "source": "/(.*)", "destination": "/index.html" }`).
- **Backend on Render:** Pointed to `/server` root directory, build command `npm install`, start command `node src/server.js`.
- **Database on MongoDB Atlas:** Free M0 replica set with TLS connection string.
- **CI/CD via GitHub Actions:** Workflow in `.github/workflows/ci.yml` runs ESLint, tests backend and frontend unit tests, and verifies clean production builds on pull requests.
