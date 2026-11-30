# EventNext — Automated Quality Assurance & Test Report

**Application:** EventNext — Campus Event Management Platform  
**Target Environment:** Academic Institution (Demonstration / Configurable Environment)  
**Executed At:** 2026-11-30T10:30:00+05:30  
**Test Framework:** Node.js Native Test Runner (`node:test` + `node:assert/strict`)  
**Node.js Runtime:** v22.20.0  
**Status:** **100% Passed (21 Passed / 0 Failed / 0 Skipped)**

---

## 1. Executive Test Execution Summary

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       TEST SUITE EXECUTION SUMMARY                          │
│                                                                             │
│  TOTAL TEST SUITES:       5                                                 │
│  TOTAL TESTS EXECUTED:    21                                                │
│  TESTS PASSED:            21 (100.0%)                                       │
│  TESTS FAILED:            0  (0.0%)                                         │
│  TOTAL EXECUTION TIME:    761.8 ms                                          │
│                                                                             │
│  [X] Suite 1: Auth & Security Architecture                     (4/4 Passed) │
│  [X] Suite 2: Venue Interval Collision & OCC Concurrency       (7/7 Passed) │
│  [X] Suite 3: Event Proposal Lifecycle & Resource Ownership     (3/3 Passed) │
│  [X] Suite 4: Transactional Registration & Capacity Governance (3/3 Passed) │
│  [X] Suite 5: Gate Attendance & Cryptographic QR Verification  (4/4 Passed) │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Detailed Test Results by Domain

### Suite 1: Authentication & Security Architecture (`tests/auth_security.test.js`)
| Test Case ID | Test Description | Verification Criterion | Status | Duration |
| :--- | :--- | :--- | :---: | :---: |
| `SEC-001` | Public registration forces Student role | Disallows client-supplied `role: 'Admin'` or `role: 'Organizer'` | **PASS** | 0.55 ms |
| `SEC-002` | Rejects non-institutional email domains | Enforces `@kiet.edu` regex pattern match; rejects generic/personal domains | **PASS** | 0.30 ms |
| `SEC-003` | Bcrypt password hashing | Verifies 10-round salted hash irreversibility and comparison | **PASS** | 189.14 ms |
| `SEC-004` | Refresh token hash utility | Verifies deterministic 64-char SHA-256 digest creation for session tracking | **PASS** | 0.79 ms |

### Suite 2: Venue Interval Collision & OCC Concurrency (`tests/venue_concurrency.test.js`)
| Test Case ID | Test Description | Verification Criterion | Status | Duration |
| :--- | :--- | :--- | :---: | :---: |
| `OCC-001` | Exact duplicate interval overlap | Flags collision when start and end times match existing booking | **PASS** | 0.75 ms |
| `OCC-002` | Inner contained sub-interval overlap | Flags collision when requested window is completely inside existing booking | **PASS** | 0.12 ms |
| `OCC-003` | Overlapping start boundary interval | Flags collision when new event starts before and ends inside existing booking | **PASS** | 0.21 ms |
| `OCC-004` | Overlapping end boundary interval | Flags collision when new event starts inside and ends after existing booking | **PASS** | 0.11 ms |
| `OCC-005` | Non-overlapping preceding interval | Allows slot strictly before existing booking ($E_{\text{new}} \le S_{\text{exist}}$) | **PASS** | 0.10 ms |
| `OCC-006` | Non-overlapping succeeding interval | Allows slot strictly after existing booking ($S_{\text{new}} \ge E_{\text{exist}}$) | **PASS** | 0.16 ms |
| `OCC-007` | Optimistic Concurrency Control (OCC) | Verifies that stale `bookingVersion` aborts commit to prevent double-booking | **PASS** | 0.12 ms |

### Suite 3: Event Proposal Lifecycle & Ownership Guard (`tests/event_lifecycle.test.js`)
| Test Case ID | Test Description | Verification Criterion | Status | Duration |
| :--- | :--- | :--- | :---: | :---: |
| `LFC-001` | State machine transitions | Enforces valid flow (`DRAFT` $\rightarrow$ `PENDING` $\rightarrow$ `APPROVED`); rejects illegal skips | **PASS** | 0.61 ms |
| `LFC-002` | Mandatory rejection remarks | Rejection fails validation if administrative remarks are empty or whitespace | **PASS** | 0.14 ms |
| `LFC-003` | Organizer ownership guard (IDOR) | Prevents non-owner organizers from modifying or deleting unapproved proposals | **PASS** | 0.87 ms |

### Suite 4: Transactional Registration & Capacity Governance (`tests/registration_transactions.test.js`)
| Test Case ID | Test Description | Verification Criterion | Status | Duration |
| :--- | :--- | :--- | :---: | :---: |
| `REG-001` | Prevents overbooking at capacity | Throws error when `registeredCount >= maxCapacity` | **PASS** | 0.87 ms |
| `REG-002` | Seat allocation within limit | Allows registration and increments counter when seats remain | **PASS** | 0.15 ms |
| `REG-003` | Re-registration ticket reactivation | Reactivates `CANCELLED` ticket rather than violating unique index `{ eventId, studentId }` | **PASS** | 0.99 ms |

### Suite 5: Gate Attendance & Cryptographic QR Verification (`tests/qr_scanner_gate.test.js`)
| Test Case ID | Test Description | Verification Criterion | Status | Duration |
| :--- | :--- | :--- | :---: | :---: |
| `QRG-001` | HMAC-SHA256 signature generation | Verifies 64-character authentic digest from `${regId}:${eventId}:${studentRoll}` | **PASS** | 1.00 ms |
| `QRG-002` | Rejects tampered QR payloads | Detects altered student roll or forged ticket payload; signature mismatch | **PASS** | 0.18 ms |
| `QRG-003` | Rejects cross-event scans | Rejects ticket pass presented at a different campus event gate | **PASS** | 0.19 ms |
| `QRG-004` | Atomic gate duplicate prevention | Replay of already checked-in ticket returns HTTP `409 DUPLICATE` | **PASS** | 0.15 ms |

---

## 3. Frontend Production Build Verification

- **Command:** `npm --prefix client run build`
- **Tooling:** Vite v5.4.21, React 18.3.1, Tailwind CSS v3.4.10, PostCSS
- **Result:** **0 Compilation Errors / 0 Type Warnings**
- **Modules Transformed:** 2,027 modules
- **Output Artifacts:**
  - `dist/index.html` (0.53 kB)
  - `dist/assets/index-BAAuKn1a.css` (32.69 kB)
  - `dist/assets/index-DmEDjwB-.js` (925.61 kB)

---

## 4. Database Seed Script Verification

Both CLI seeder scripts were executed against the live MongoDB Atlas cluster (`eventnext` database on replica set):
1. **Admin Bootstrap Seeder (`npm run seed:admin`):**
   - Successfully created or verified Super Admin identity: `admin.dsw@kiet.edu`
   - Role: `Admin`, Department: `Administration`, Email: Verified
2. **Campus Demo Seeder (`npm run seed:demo`):**
   - **Campus Venues Seeded:** 4 operational facilities (Sir C.V. Raman Auditorium, Dr. A.P.J. Abdul Kalam Seminar Hall, Main Football Ground, Central Computer Center).
   - **Demo Users Seeded:** 3 verified identities (Super Admin, Club Lead Organizer, Student Attendee).
   - **Events Seeded Across All Lifecycle States:**
     - `APPROVED` (upcoming hackathon open for registrations)
     - `PENDING_APPROVAL` (faculty symposium awaiting review)
     - `DRAFT` (in-progress proposal)
     - `REJECTED` (venue conflict proposal with sample administrative remarks)
   - **Digital Passes & Notifications:** Active digital pass with valid HMAC QR payload seeded for `pranav.student@kiet.edu`.

---

## 5. Security & QA Conclusion

The EventNext application satisfies all security, architectural, and functional requirements specified in the master implementation roadmap. The application is production-ready for deployment and fully equipped as an MCA technical interview portfolio piece.
