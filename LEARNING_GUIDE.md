# EventNext — Software Engineering Learning & Interview Guide

> A comprehensive technical mentor guide for Master of Computer Applications (MCA) students and SDE-1 candidates preparing for software engineering technical interviews.

---

## 1. Executive Summary & Purpose

When interviewing for Full-Stack or Backend Software Engineering roles (SDE-1), interviewers do not simply want to see that an application "works." They look for:
1. **Architectural Maturity:** Why did you choose specific patterns over simpler alternatives?
2. **Concurrency & Data Consistency:** How does your system behave when 100 students click "Register" for the last 5 seats simultaneously?
3. **Defense-in-Depth Security:** What happens if someone tampers with a JWT or presents a screenshot of someone else's QR pass?
4. **Resilience & Production Preparedness:** How do you handle distributed sessions, cross-site cookies, and network retries?

This guide breaks down every critical engineering decision in **EventNext** so you can confidently articulate the *why*, *how*, and *trade-offs* in technical interviews.

---

## 2. Authentication Architecture: Dual-Token Rotation & Session Management

### The Problem with Naive JWT Implementations
Many tutorial projects store a single JWT in `localStorage` with a 30-day expiration.
- **Vulnerability 1: XSS Token Theft:** Any malicious JavaScript or vulnerable npm package can read `localStorage.getItem('token')` and exfiltrate the user's credentials.
- **Vulnerability 2: Inability to Revoke:** Stateless JWTs cannot be revoked before they expire. If a student's account is suspended or a laptop is stolen, the token remains valid until expiration.
- **Vulnerability 3: CSRF in Cookie-only setups:** Blindly storing tokens in cookies without SameSite and CSRF validation allows malicious websites to forge requests.

### EventNext's Solution: The Dual-Token Session Model

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       DUAL-TOKEN ROTATION LIFECYCLE                         │
│                                                                             │
│  [ Client Browser ]                                  [ Express Server ]     │
│          │                                                    │             │
│          │── 1. POST /auth/login ────────────────────────────>│             │
│          │<── 2. AccessToken (15m, JSON) + Set-Cookie ────────│             │
│          │       RefreshToken (7d, HttpOnly, Lax)             │             │
│          │                                                    │             │
│          │── 3. GET /api/v1/protected (Bearer AccessToken) ──>│             │
│          │<── 4. 200 OK ──────────────────────────────────────│             │
│          │                                                    │             │
│      [15m passes; AccessToken expires]                        │             │
│          │                                                    │             │
│          │── 5. POST /auth/refresh-token (Cookie automatically│             │
│          │      sent by browser) ────────────────────────────>│             │
│          │                                                    ├── Find sess │
│          │                                                    ├── Invalidate│
│          │                                                    │   old token │
│          │                                                    └── Issue new │
│          │<── 6. New AccessToken + Rotated RefreshToken Cookie│   pair      │
└─────────────────────────────────────────────────────────────────────────────┘
```

#### How Refresh Token Reuse Detection Works
1. In the database, each active session document records:
   ```javascript
   {
     userId: ObjectId,
     refreshTokenHash: String, // SHA-256 digest of raw token
     isRevoked: Boolean,
     consumedAt: Date,         // When this token was used to rotate
     expiresAt: Date
   }
   ```
2. When `POST /api/v1/auth/refresh-token` is received, the server hashes the incoming token and queries the session:
   - **Case A: Token is valid and unconsumed (`consumedAt === null`):** The server marks `consumedAt = new Date()`, issues a brand new token pair, and writes the new session.
   - **Case B: Token was ALREADY consumed (`consumedAt !== null`):** This is the cryptographic signature of a replay attack! An attacker intercepted a used refresh token and is trying to generate new access credentials.
   - **Immediate Countermeasure:** The server invokes `revokeAllUserSessions(session.userId)`. Every active session belonging to that student is immediately destroyed, locking out both the attacker and alerting the victim.

### Interview Q&A
> **Q: Why hash the refresh token in the database if it's already a cryptographically random string?**  
> **A:** If your database is ever dumped or compromised via SQL/NoSQL injection, raw tokens would allow attackers to forge active sessions. Hashing with SHA-256 ensures that even with read access to the database, an attacker cannot generate valid refresh cookies.

---

## 3. Concurrency Control: Preventing Campus Venue Double-Bookings

### The Race Condition
Consider two student clubs (e.g., *Google Developer Student Club* and *Technocrats*) submitting proposals for the **Sir C.V. Raman Auditorium** for December 15th from 10:00 AM to 2:00 PM.
Two administrators simultaneously review the queue. Admin A clicks "Approve" at 10:00:00.100; Admin B clicks "Approve" at 10:00:00.105. Without concurrency control, both writes commit, creating an embarrassing real-world campus collision.

### Pessimistic Locking vs. Optimistic Concurrency Control (OCC)
- **Pessimistic Locking (`SELECT FOR UPDATE`):** Locks the row/table until the transaction commits. High contention reduces throughput and risks deadlocks.
- **Optimistic Concurrency Control (OCC):** Assumes conflicts are rare. We track a version number (`bookingVersion`) on the resource. Before committing an update, we verify that the version hasn't changed.

### EventNext's Implementation in MongoDB

```javascript
// Step 1: Check interval collision
// Mathematical condition: S_existing < E_new AND E_existing > S_new
const conflictingBooking = await Event.findOne({
  _id: { $ne: event._id },
  venueRef: event.venueRef,
  status: { $in: ['APPROVED', 'ONGOING'] },
  startDate: { $lt: event.endDate },
  endDate: { $gt: event.startDate }
}).session(session);

if (conflictingBooking) {
  throw new AppError('Venue collision detected.', 409);
}

// Step 2: Optimistic Version Increment
const updatedVenue = await Venue.findOneAndUpdate(
  { _id: venue._id, bookingVersion: venue.bookingVersion },
  { $inc: { bookingVersion: 1 } },
  { session, new: true }
);

if (!updatedVenue) {
  // Another administrator concurrently modified the venue!
  throw new AppError('Concurrent venue modification. Transaction aborted.', 409);
}
```

### Interview Q&A
> **Q: Explain the mathematical logic for checking interval overlap.**  
> **A:** Given two time intervals $[S_1, E_1]$ and $[S_2, E_2]$, they overlap if and only if:
> $$S_1 < E_2 \quad \text{and} \quad E_1 > S_2$$
> This clean condition accounts for all collision cases: partial overlap at start, partial overlap at end, complete containment, and exact match, while allowing adjacent intervals ($E_1 = S_2$).

---

## 4. Multi-Document ACID Transactions: Seat Capacity Reservation

### The Problem: Overselling Campus Hackathon Seats
An auditorium has a maximum capacity of 100 seats. 99 seats are registered. Two students submit registration at the exact same millisecond.
1. Thread A reads `registeredCount = 99` ($< 100$).
2. Thread B reads `registeredCount = 99` ($< 100$).
3. Thread A writes `registeredCount = 100` and creates ticket #100.
4. Thread B writes `registeredCount = 101` and creates ticket #101.
**Result:** 101 attendees registered for a 100-seat room (safety violation).

### EventNext's Solution: MongoDB Replica Set Transactions
Using `session.withTransaction()` guarantees atomic isolation:

```javascript
await session.withTransaction(async () => {
  const event = await Event.findById(eventId).session(session);
  
  if (event.registeredCount >= event.maxCapacity) {
    throw new AppError('Event has reached maximum seat capacity.', 400);
  }

  // Atomically increment counter
  event.registeredCount += 1;
  await event.save({ session });

  // Create unique registration document
  await Registration.create([{ eventId, studentId: userId, ticketNumber, ... }], { session });
});
```
If anything fails (or if the compound unique index `{ eventId, studentId }` detects that the student already registered), the entire transaction rolls back cleanly with zero orphaned documents.

---

## 5. Gate Attendance & Cryptographic QR Passes

### Why Plain QR Codes are Insecure
A typical amateur implementation encodes the ticket ID in a plain QR code:
`{"ticketId": "66a123"}`
- **Attack 1 (Screenshot Sharing):** Attendee A screenshots their QR code and WhatsApps it to Attendee B. Attendee B enters, and Attendee A enters 10 minutes later.
- **Attack 2 (ID Guessing):** An attacker generates QR codes for sequential numbers (`KIET-26-HACK-1001`, `KIET-26-HACK-1002`) and gains unauthorized access.

### EventNext's Cryptographic 5-Point Security Pipeline

```
1. Ticket Generation:
   Payload = `${regId}:${eventId}:${studentRoll}`
   Signature = HMAC_SHA256(Payload, QR_SIGNING_SECRET)

2. At Campus Gate:
   Live Camera Scanner reads: { regId, eventId, studentRoll, hash }

3. 5-Point Verification:
   [1] Event Status Check: Status is APPROVED or ONGOING.
   [2] Event Match Check: Scanned pass matches current event ID.
   [3] Time Window Check: Check-in only allowed within [Start - 60min, End + 2hr].
   [4] Cryptographic Authenticity: Recalculate HMAC and verify hash === expected.
   [5] Atomic Check-In: findOneAndUpdate matching { _id, status: 'REGISTERED' }.
```

#### Why Atomic `findOneAndUpdate` Prevents Replay Attacks
If two gate volunteers scan copies of the same ticket simultaneously:
```javascript
const updatedRegistration = await Registration.findOneAndUpdate(
  {
    _id: qrPayload.regId,
    status: 'REGISTERED' // Guard condition
  },
  {
    status: 'ATTENDED',
    checkedInAt: new Date(),
    checkedInBy: volunteerId
  },
  { new: true }
);
```
- First scanner matches `status: 'REGISTERED'` $\rightarrow$ succeeds with `200 VALID`.
- Second scanner queries immediately after $\rightarrow$ status is now `'ATTENDED'` $\rightarrow$ update returns `null`.
- The controller catches the null result and returns:
  `HTTP 409 DUPLICATE: "Already checked in at 10:14 AM by Volunteer 2"`.

---

## 6. Solving Cross-Site Cookies: Vercel + Render Same-Origin Reverse Proxy

### The Problem
When the frontend is hosted on `https://eventnext.vercel.app` and the backend is on `https://eventnext-api.onrender.com`:
- Modern browsers (Chrome, Safari, Firefox) classify cookies set by `onrender.com` as **third-party cookies** when called from `vercel.app`.
- Chrome's Privacy Sandbox and Safari's ITP frequently block third-party cookies or strip `SameSite: None; Secure` cookies in incognito mode.

### EventNext's Solution: Vercel Reverse Proxy Rewrite
In `client/vercel.json`:
```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://eventnext-api.onrender.com/api/:path*"
    }
  ]
}
```
In local development, `client/vite.config.js` does the exact same thing:
```javascript
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:5000',
      changeOrigin: true
    }
  }
}
```
**Why this is brilliant:**
The frontend client only ever makes calls to `/api/v1/...` on its **own origin** (`eventnext.vercel.app`). The Vercel edge network proxies the request to Render server-to-server.
- Cookies are strictly **first-party** (`SameSite: Lax`).
- Third-party cookie blocking is completely bypassed.
- No complex CORS whitelist changes required.

---

## 7. Anti-AI Handcrafted Academic Design System

Interviewers often penalize junior portfolios that look like generic, AI-generated boilerplate (neon gradients, purple glowing cards, glassmorphic blur, and giant empty marketing hero sections).

EventNext adheres to a strict **Academic Institutional Palette**:
- **Primary Navy (`#142B4A`):** Trust, discipline, administrative authority.
- **Secondary Blue (`#2563EB`):** High clarity for student CTAs.
- **Canvas Slate (`#FFFFFF` and `#F5F7FA`):** High contrast, readability.
- **Border Slate (`#E2E8F0`):** Structured table grids and card division.
- **Typography:** `Inter` sans-serif with moderate heading scales (`text-xl`, `text-2xl`) and dense data density suitable for real faculty and student use.

---

## 8. SDE-1 Interview Cheatsheet

| Question | Short Answer | Deep Technical Explanation |
| :--- | :--- | :--- |
| *How do you prevent IDOR on event edits?* | Custom ownership middleware. | `checkEventOwnership` compares `req.user._id.toString() === event.organizerRef.toString()`. Admins bypass, while unauthorized organizers receive `403 Forbidden`. |
| *Why use bcrypt over SHA-256 for passwords?* | SHA-256 is too fast; bcrypt is key-stretching and salted. | Fast hashing algorithms allow brute-force attackers to compute billions of guesses per second with GPUs. Bcrypt has a configurable work factor ($2^{\text{cost}}$ iterations) and auto-generates a unique salt per password. |
| *What is the difference between role authorization and authentication?* | Authentication identifies *who* you are; authorization decides *what* you can do. | `verifyToken` handles authentication (verifying JWT signature and session validity). `authorizeRoles('Admin', 'Organizer')` handles authorization. |
| *How do you prevent privilege escalation on registration?* | Disallow client role input. | The registration controller explicitly hardcodes `role: ROLES.STUDENT`. Even if an attacker injects `{ role: 'Admin' }` in Postman, the server strips and ignores it. |
| *Why use Mongoose transactions?* | To guarantee ACID atomicity across multiple collections. | Without a transaction, if an event counter increments but the server crashes before creating the registration document, the database enters an inconsistent state. |
