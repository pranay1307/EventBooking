# EventNext — Campus Event Management Platform

> A production-ready, security-hardened MERN stack application for institutional event scheduling, proposal governance, transactional ticketing, and live gate attendance verification.

![Node.js](https://img.shields.io/badge/Node.js-v20%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-v4.19-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20ReplicaSet-47A248?logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-v18.3-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-v5.4-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v3.4-06B6D4?logo=tailwind-css&logoColor=white)

---

## 1. Project Overview & Institutional Context

**EventNext** is engineered to eliminate campus event management chaos: overlapping auditorium double-bookings, unverified attendee rosters, ticket scalping/forgery, and fragmented administrative approvals.

Built for **KIET Group of Institutions** (treated as configurable demonstration data), the platform connects three institutional tiers:
1. **Students:** Discover campus hackathons, technical symposia, and cultural fests; claim verified digital passes with instant cryptographic QR tickets; track registered activities.
2. **Event Organizers (Clubs / Societies / Faculty):** Draft structured event proposals; verify venue availability before submission; track real-time attendee registrations; conduct live in-browser camera QR check-ins; export official attendance records as CSV.
3. **College Administration (DSW / Dean / Academic Directors):** Centrally manage campus venues; review pending proposals with automated interval collision warnings; atomically approve venues with Optimistic Concurrency Control (OCC); manage campus member privileges; monitor institutional participation analytics.

---

## 2. Key Architecture & Engineering Decisions

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       EVENTNEXT SYSTEM ARCHITECTURE                         │
│                                                                             │
│  [ React 18 + Vite Frontend (SPA) ] ── (Port 5173 / Vercel Edge)            │
│            │                                                                │
│            │  /api/v1/* (Reverse Proxy / Same-Origin)                       │
│            ▼                                                                │
│  [ Express 4.19 REST API Server ] ──── (Port 5000 / Render Backend)         │
│            │                                                                │
│    ├── Cookie Parser + JWT Refresh Token Rotation (7-day Session Model)     │
│    ├── Anti-CSRF Header Guard (X-Client-App: EventNext)                     │
│    ├── Real-Time Privilege & Suspension Verification (verifyToken)          │
│    ├── Venue Booking OCC Guard (Venue.bookingVersion)                       │
│    └── Cryptographic HMAC-SHA256 QR Verification Engine                     │
│            │                                                                │
│            ▼                                                                │
│  [ MongoDB Atlas Replica Set ] ─────── (Multi-Document ACID Transactions)   │
│    ├── Users (Role: Student, Organizer, Admin)                              │
│    ├── Sessions (Hashed Refresh Tokens, Family Revocation)                  │
│    ├── Venues (bookingVersion, Availability, Amenities)                     │
│    ├── Events (Lifecycle State Machine, Registered Count)                   │
│    ├── Registrations (Unique Compound Index {eventId, studentId})           │
│    ├── ApprovalLogs (Immutable Supervisory Trail)                           │
│    └── Notifications (Real-Time In-App Alert Queue)                         │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Core Technical Highlights
1. **Dual-Token Authentication with Family Reuse Revocation:**
   - Short-lived Access Tokens (15m) delivered in memory / JSON headers.
   - Long-lived Refresh Tokens (7d) stored exclusively in `HttpOnly`, `SameSite: Lax`, `Secure` cookies.
   - Refresh token rotation: Every rotation invalidates the old token and records `consumedAt`. Replaying an already-consumed token triggers immediate family revocation (all sessions for that user are revoked), preventing session hijacking.
2. **Privilege Escalation Defense:**
   - Public registration strictly enforces the `Student` role regardless of client payloads.
   - Organizer privileges can only be granted by an authenticated Administrator (`PATCH /api/v1/admin/users/:id/role`) and require verified `@kiet.edu` email ownership.
   - Admin seeding is restricted to secure CLI scripts (`npm run seed:admin`).
3. **Multi-Document ACID Transactions (`session.withTransaction`):**
   - Student event reservations atomically check capacity limits, verify the registration deadline, increment `event.registeredCount`, and create the registration record.
   - Re-registration reactivates previously cancelled registrations without violating compound unique indexes.
4. **Optimistic Concurrency Control (OCC) for Venue Scheduling:**
   - Solves the classic auditorium double-booking race condition. When administrators review pending proposals, approval verifies temporal interval non-overlap ($S_{\text{new}} < E_{\text{exist}} \land E_{\text{new}} > S_{\text{exist}}$) and atomically increments `Venue.bookingVersion`. Conflicting simultaneous approvals fail gracefully with HTTP 409.
5. **In-Browser Camera Gate Scanner & 5-Point Security Check:**
   - Real-time video barcode/QR scanner (`html5-qrcode`).
   - Validates event state, event identity match, 60-minute gate opening window, HMAC-SHA256 signature authenticity, and atomic single-use check-in.
   - Replays return `409 DUPLICATE` with attendee timestamp; tampered tokens return `400 INVALID`.
6. **Academic UI/UX Design System:**
   - Strictly conforms to academic aesthetics: Navy `#142B4A`, Academic Blue `#2563EB`, Slate `#F5F7FA`, Neutral text `#1F2937`, and Crisp Borders `#E2E8F0`.
   - Free of flashy AI gradients, glowing elements, floating blobs, or excessive animations.

---

## 3. Directory Layout

```
EventNest/
├── client/                     # React 18 + Vite Frontend
│   ├── public/                 # Static brand assets & favicon
│   ├── src/
│   │   ├── components/         # Common UI, Navigation, Modals, Badges
│   │   ├── context/            # AuthContext (dual-token lifecycle)
│   │   ├── pages/
│   │   │   ├── public/         # Directory, Detail, Login, Register, About, Contact
│   │   │   ├── student/        # Passes, Tickets, Registration history, Profile
│   │   │   ├── organizer/      # Proposal creation, Event management, Roster, Gate Scanner
│   │   │   └── admin/          # Governance desk, User roles, Venues, Analytics, Audit logs
│   │   ├── services/           # Axios client with auto-refresh interceptors & CSRF headers
│   │   ├── App.jsx             # React Router v6 tree with ProtectedRoute role guards
│   │   └── main.jsx
│   ├── tailwind.config.js      # Academic institutional color tokens
│   └── vite.config.js          # Same-origin development API proxy
│
├── server/                     # Node.js + Express Backend
│   ├── src/
│   │   ├── config/             # Environment, Database, Constants (Roles, Statuses)
│   │   ├── controllers/        # REST controllers (Auth, Event, Admin, Venue, Registration)
│   │   ├── middlewares/        # JWT Auth, CSRF, Ownership (IDOR), Rate Limiters, Errors
│   │   ├── models/             # Mongoose Schemas (User, Session, Venue, Event, Registration)
│   │   ├── routes/             # Versioned API routes (/api/v1/*)
│   │   ├── services/           # Token rotation, Sessions, Email dispatchers
│   │   ├── utils/              # Admin Seeder, Comprehensive Demo Seeder, AppError
│   │   ├── app.js              # Express app configuration & middleware pipeline
│   │   └── server.js           # Server bootstrap & process lifecycle
│   ├── tests/                  # Automated integration tests (node:test native runner)
│   │   ├── auth_security.test.js
│   │   ├── venue_concurrency.test.js
│   │   ├── event_lifecycle.test.js
│   │   ├── registration_transactions.test.js
│   │   └── qr_scanner_gate.test.js
│   └── package.json
│
├── PRD.md                      # Product Requirements Document v1.1.0
├── ARCHITECTURE.md             # System & Security Architecture v1.1.0
├── DATABASE.md                 # Schemas, Relationships, Indexes & Concurrency v1.1.0
├── API_DOCUMENTATION.md        # Comprehensive REST API Specification v1.1.0
├── DEVELOPMENT_ROADMAP.md      # Milestones, Sprints & Risk Matrix v1.1.0
├── IMPLEMENTATION.md           # Master Implementation Checklist & Status
├── LEARNING_GUIDE.md           # Technical Mentor Interview Guide (MCA / SDE-1)
└── TEST_REPORT.md              # Automated QA Verification & Execution Report
```

---

## 4. Getting Started & Installation

### Prerequisites
- **Node.js:** v20.15.0 or higher (v22 recommended)
- **npm:** v10 or higher
- **MongoDB Atlas:** Replica set cluster URI (ACID multi-document transactions require a replica set)

### Step 1: Clone Repository & Install Dependencies
```bash
# Clone the repository
git clone https://github.com/your-username/eventnext.git
cd eventnext

# Install workspace dependencies
npm install
```

### Step 2: Configure Environment Variables
Copy the sample environment file in `server/`:
```bash
cp server/.env.example server/.env
```
Ensure your `server/.env` contains valid credentials:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/eventnext?retryWrites=true&w=majority
JWT_ACCESS_SECRET=your_super_secret_jwt_access_key_min_32_chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=your_super_secret_jwt_refresh_key_min_32_chars
REFRESH_TOKEN_EXPIRES_IN=7d
QR_SIGNING_SECRET=your_cryptographic_hmac_secret_for_qr_verification
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
```

### Step 3: Seed Database with Realistic Demonstration Data
Run the built-in demonstration seeder to populate campus venues, student accounts, active proposals, and verified passes:
```bash
# Bootstrap Initial Admin
npm --prefix server run seed:admin

# Populate Full Campus Demo Data
npm --prefix server run seed:demo
```

### Pre-Configured Demo Accounts
| Role | Email Address | Password | Privileges |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin.dsw@kiet.edu` | `DemoPass123!` | Proposal approval/rejection, user role governance, venue configuration, audit log inspection |
| **Organizer** | `aayush.organizer@kiet.edu` | `DemoPass123!` | Event proposal creation, draft submission, attendee roster, live camera gate scanner |
| **Student** | `pranav.student@kiet.edu` | `DemoPass123!` | Event discovery, registration, digital pass display, QR presentation, feedback ratings |

### Step 4: Run Development Servers
Open two terminal windows:

```bash
# Terminal 1: Start Express API Backend (Port 5000)
npm --prefix server run dev

# Terminal 2: Start Vite React Frontend (Port 5173)
npm --prefix client run dev
```

Visit `http://localhost:5173` in your browser.

---

## 5. Automated Testing Suite

EventNext uses Node.js's native test runner (`node:test` + `node:assert/strict`) with zero external test overhead and full ES module support.

To execute all integration tests:
```bash
npm --prefix server test
```

### Test Coverage Highlights
- **Auth & Security:** Public registration role enforcement, institutional email domain validation, salted bcrypt irreversibility, and deterministic SHA-256 session token hashing.
- **Venue Concurrency:** Mathematical interval collision checks ($S_1 < E_2 \land E_1 > S_2$) across inner, start, and end overlaps; OCC version mismatch race detection.
- **Event Lifecycle:** State machine transitions, mandatory remarks on rejection, and IDOR ownership authorization.
- **Transactional Registration:** Max capacity limits, future deadline enforcement, and cancelled ticket reactivation without compound index violations.
- **Gate Attendance & QR Scanner:** Cryptographic HMAC signature validation, tampered QR payload rejection, and duplicate entry blocking (`409 DUPLICATE`).

---

## 6. Core REST API Endpoints

### Authentication & Sessions (`/api/v1/auth`)
- `POST /register` — Student registration (forces `Student` role)
- `POST /login` — Authenticate, issue 15m access token & set 7d HttpOnly refresh cookie
- `POST /refresh-token` — Rotate refresh token with session family tracking
- `POST /logout` — Revoke active session and clear cookie
- `POST /verify-email` — Verify institutional email ownership token
- `POST /forgot-password` — Issue password reset token
- `POST /reset-password` — Complete password recovery

### Campus Venues (`/api/v1/venues`)
- `GET /` — List operational campus facilities
- `GET /:id` — Get venue capacity & amenities
- `GET /:id/availability` — Check slot availability for a date
- `POST /` — Register new venue *(Admin only)*
- `PUT /:id` — Update venue capacity & maintenance status *(Admin only)*

### Event Proposals & Directory (`/api/v1/events`)
- `GET /` — Filter approved public events (search, category, date)
- `GET /:id` — Detailed event view & remaining seat count
- `POST /` — Create draft proposal *(Organizer only)*
- `PATCH /:id/submit` — Submit draft for administration review *(Organizer only)*
- `PUT /:id/resubmit` — Resubmit rejected proposal *(Organizer only)*
- `POST /:id/announcements` — Broadcast update to attendees *(Organizer only)*

### Administrative Governance (`/api/v1/admin`)
- `GET /proposals` — Approval queue with automated collision warnings
- `PATCH /proposals/:id/review` — Concurrency-safe approval or rejection with mandatory remarks
- `GET /users` — Directory of registered campus members
- `PATCH /users/:id/role` — Promote verified Student to Organizer
- `PATCH /users/:id/status` — Suspend or reactivate account (triggers immediate session revocation)
- `GET /analytics/overview` — Institutional KPIs & department turnout metrics
- `GET /audit-logs` — Immutable supervisory audit trail

### Registration & Gate Attendance (`/api/v1/registrations`)
- `POST /events/:eventId/register` — Transactional seat reservation
- `PATCH /events/:eventId/cancel` — Cancel registration and restore capacity
- `GET /my-passes` — Retrieve digital passes with HMAC-SHA256 QR payloads
- `GET /events/:eventId/roster` — Attendee roster with filters & search *(Organizer only)*
- `GET /events/:eventId/export-csv` — Download attendee roster as CSV *(Organizer only)*
- `POST /events/:eventId/scan` — 5-point gate scanner verification *(Organizer only)*
- `POST /events/:eventId/checkin-manual` — Roll number manual fallback check-in *(Organizer only)*

---

## 7. Production Deployment Guide

### Vercel (Frontend SPA)
1. Link repository to Vercel with Root Directory set to `client`.
2. Framework Preset: `Vite`.
3. Build Command: `npm run build`, Output Directory: `dist`.
4. `client/vercel.json` automatically configures reverse proxy rewrites to forward `/api/:path*` to the Render backend, guaranteeing strict same-origin cookie delivery and eliminating third-party cookie restrictions.

### Render (Backend API)
1. Create a Web Service pointing to repository with Root Directory set to `server`.
2. Build Command: `npm install`.
3. Start Command: `node src/server.js`.
4. Add environment variables from `server/.env.example`.
5. Set `NODE_ENV=production`.

---

## 8. License & Institutional Disclaimer

This project is licensed under the MIT License.

**Institutional Disclaimer:** EventNext is developed for demonstration, software engineering interview presentation, and portfolio showcase purposes. All institution names, campus facilities, and club designations represent demonstration data and do not claim official affiliation with KIET Group of Institutions.
