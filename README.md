# EventNest — Campus Event Management Platform

> A full-stack, database-driven MERN application for institutional event scheduling, proposal governance, transactional ticketing, six-digit OTP verification, and cryptographic gate attendance.

![Node.js](https://img.shields.io/badge/Node.js-v20%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-v4.19-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20ReplicaSet-47A248?logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-v18.3-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-v5.4-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v3.4-06B6D4?logo=tailwind-css&logoColor=white)

---

## 1. Project Overview

**EventNest** eliminates fragmented campus event coordination—overlapping hall reservations, unverified rosters, ticket reuse, and manual spreadsheet tracking—through one database-backed web portal.

Institutional identity, allowed email domains, departments, academic years, sections, event categories, ticket prefixes, and contact details are served dynamically from MongoDB (`CampusConfig`) and editable by authorized administrators (`PUT /api/v1/admin/config`).

### Three-Tier Role Architecture
1. **Student:** Registers with strict 3-tier validation (all academic fields mandatory), verifies ownership via a **6-digit email OTP**, discovers approved campus events, claims ACID-protected digital passes, views scannable HMAC-signed QR passes, cancels/re-registers with fresh credentials, manages notifications, and submits verified attendee feedback.
2. **Event Organizer (Club Lead / Faculty):** Promoted explicitly by an Admin. Creates `DRAFT` proposals, edits drafts, checks live venue interval availability, submits proposals (`PENDING_APPROVAL`), revises and resubmits `REJECTED` proposals, broadcasts announcements, manages attendee rosters with DB-filtered search and formula-safe CSV exports, and checks attendees in via live browser QR scanner or atomic roll-number fallback.
3. **College Admin (Dean / Administration):** Manages campus venues & booking schedules, approves or rejects proposals using Optimistic Concurrency Control (`Venue.bookingVersion`), promotes/demotes user roles, suspends accounts with instant session revocation, configures institutional settings, views live participation analytics, and inspects immutable audit logs.

---

## 2. Architecture & Security Highlights

- **3-Tier Student Registration Validation:** Frontend field validation (no pre-selected dropdown defaults), Express controller sanitization/policy checks, and Mongoose schema enforcement with a partial unique index on `universityRollNo`.
- **Six-Digit Email OTP Engine:** Cryptographically random 6-digit OTPs (`crypto.randomInt`) protected with HMAC-SHA256 digests (`OTP_SECRET` + user + challenge ID), 5-minute TTL, max 5 wrong attempts, 60-second resend cooldown, constant-time `crypto.timingSafeEqual` verification, and atomic single-use consumption.
- **Real Nodemailer SMTP Delivery:** Sends real emails whenever `EMAIL_MODE=smtp` (including during `NODE_ENV=development`) over STARTTLS (port 587) without silent fallback. Includes `npm --prefix server run verify:smtp`.
- **Concurrency-Safe Session Model (`Session` + JWT):** Short-lived Access Tokens (`15m`) bound to a revocable `Session` ID (`sid`) paired with `HttpOnly`, `SameSite=Lax` Refresh Tokens (`REFRESH_TOKEN_EXPIRES_IN`). Atomic `findOneAndUpdate` rotation includes a 5-second concurrent-request grace window and revokes the entire session family upon replay theft.
- **ACID Multi-Document Transactions & Venue OCC:** Event seat reservations/cancellations run inside `session.withTransaction()` with atomic seat decrements/increments; proposal approvals enforce mathematical interval non-overlap ($S_1 < E_2 \land E_1 > S_2$) and atomic `Venue.bookingVersion` checks.
- **Cryptographic Gate Verification:** QR hashes bind `(regId, eventId, studentRoll, ticketVersion)` via HMAC-SHA256 (`QR_SIGNING_SECRET`). Re-registering after cancellation increments `ticketVersion` so old cancelled QR passes can never be reused.

---

## 3. Environment Configuration (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure your credentials:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
CORS_ALLOWED_ORIGINS=http://localhost:5173

MONGO_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/EventNest?retryWrites=true&w=majority

JWT_ACCESS_SECRET=your_min_64_char_access_secret
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN=7d
QR_SIGNING_SECRET=your_qr_hmac_secret
OTP_SECRET=your_otp_hmac_secret

ALLOWED_EMAIL_DOMAINS=kiet.edu,gmail.com
CAMPUS_NAME=KIET Group of Institutions
TICKET_PREFIX=EVN

EMAIL_MODE=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_gmail@gmail.com
SMTP_PASS=your_16_char_gmail_app_password
EMAIL_FROM=EventNest <your_gmail@gmail.com>

ADMIN_NAME=Super Admin
ADMIN_EMAIL=admin.dsw@kiet.edu
ADMIN_PASSWORD=YourStrongAdminPassword123!
ADMIN_DEPARTMENT=Administration
```

### Gmail SMTP Setup
1. Enable **2-Step Verification** on the sender Google Account.
2. Generate a 16-character **App Password** under Google Account Security $\rightarrow$ App Passwords.
3. Set `EMAIL_MODE=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=<your gmail>`, and `SMTP_PASS=<your 16-char app password>`.
4. Verify SMTP connectivity before starting:
   ```bash
   npm --prefix server run verify:smtp
   ```

---

## 4. Common Commands

| Action | Command | Notes |
| :--- | :--- | :--- |
| **Install dependencies** | `npm install` | Installs monorepo root, `server`, and `client` workspaces |
| **Verify Gmail SMTP** | `npm --prefix server run verify:smtp` | Tests TCP + STARTTLS + authentication cleanly |
| **Create Admin account** | `npm --prefix server run seed:admin` | Idempotent bootstrap using `ADMIN_*` env variables |
| **Seed demo campus data** | `npm --prefix server run seed:demo` | Populates demo venues, users, events, passes, notifications |
| **Start Backend API** | `npm --prefix server run dev` | Starts Express server on port `5000` |
| **Start Frontend SPA** | `npm --prefix client run dev` | Starts Vite dev server on port `5173` with `/api` proxy |
| **Run All Automated Tests** | `npm --prefix server test` | Runs unit tests + live Express integration tests on isolated `EventNest_integration_test` DB |
| **Build Frontend** | `npm --prefix client run build` | Builds optimized Vite production bundle in `client/dist/` |

---

## 5. Deployment Configuration

- **Frontend (Vercel):** Set Root Directory to `client`, Build Command `npm run build`, Output `dist`. `client/vercel.json` rewrites `/api/:path*` to the Render API domain so cookies remain same-origin (`SameSite=Lax`).
- **Backend (Render):** Set Root Directory to `server`, Build Command `npm install`, Start Command `node src/server.js`, and configure production environment variables (`NODE_ENV=production`).
- **Database (MongoDB Atlas):** Requires an Atlas Replica Set cluster so `session.withTransaction()` ACID transactions succeed.

---

## 6. Known Limitations

1. **QR Screenshot Sharing:** Cryptographic HMAC signatures prevent ticket forgery and duplicate scans of the same ticket, but cannot inherently prevent two people from sharing a screenshot *before* either checks in. Organizers should visually confirm attendee identity (`fullName` and `universityRollNo` displayed on the scanner confirmation card) against physical college ID cards.
2. **In-Browser Camera Hardware:** Live QR camera scanning requires browser camera permissions and HTTPS in production (or `localhost` in development); devices without cameras should use the atomic manual roll-number check-in fallback.
3. **Real Inbox Confirmation:** Automated integration tests exercise the full registration and OTP endpoints via `EMAIL_MODE=test`; real Gmail inbox delivery depends on valid Gmail App Password + `SMTP_HOST=smtp.gmail.com` in `server/.env`.
