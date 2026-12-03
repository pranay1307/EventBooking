# REST API Documentation & Specification
## EventNest — Campus Event Management Platform for KIET Group of Institutions

**Document Version:** 2.0.0  
**Authors:** Senior Software Architect & Security Engineer  
**API Specification Standard:** RESTful JSON API  
**Base URL:** `https://EventNest.kiet.edu/api/v1` (Local: `http://localhost:5000/api/v1`)  
**Status:** Production-Hardened (Gap Closure Complete)  

---

## 1. Global API Standards & Conventions

### 1.1 HTTP Status Codes
| Code | Meaning | Usage Scenario |
| :--- | :--- | :--- |
| `200 OK` | Success | Read (`GET`), standard updates (`PUT`/`PATCH`), and successful actions. |
| `201 Created` | Created | Resource successfully created (User signup, Proposal creation, Registration). |
| `400 Bad Request` | Client Error | Input validation failure, deadline passed, invalid signature. |
| `401 Unauthorized` | Unauthenticated | Missing or expired JWT access token. |
| `403 Forbidden` | Unauthorized | Insufficient role or failure of ownership guard (`checkEventOwnership`). |
| `404 Not Found` | Not Found | Resource does not exist or unapproved event requested by unauthorized user. |
| `409 Conflict` | Conflict | Duplicate active registration, venue collision, or already checked in. |
| `429 Too Many Requests` | Rate Limited | Exceeded rate limits (Auth: 5/15m, Global: 300/15m). |
| `500 Server Error` | Server Exception | Uncaught runtime error (sanitized in production). |

### 1.2 Standard JSON Envelope Formats

**Success Response:**
```json
{
  "success": true,
  "message": "Resource retrieved successfully",
  "data": { ... },
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalItems": 48,
    "hasMore": true
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "message": "Validation failed on provided inputs",
  "errors": [
    {
      "field": "registrationDeadline",
      "message": "Registration deadline must be prior to event start date"
    }
  ]
}
```

### 1.3 Authentication & Cookie Standards
- **Access Token:** Passed via header: `Authorization: Bearer <jwt_access_token>`. Lifetime: 15 minutes.
- **Refresh Token:** Passed automatically via HttpOnly cookie: `refreshToken=<hex_token>`. Scoped to path `/api/v1/auth`, `SameSite=Lax`, `Secure` (production). Lifetime: 7 days.

---

## 2. Authentication & Identity Endpoints (`/auth`)

### 2.1 Public User Registration
- **Method & Route:** `POST /api/v1/auth/register`
- **Access Level:** Public
- **Privilege Rule:** Server enforces `role = 'Student'`. Any client-supplied `role` is disregarded.
- **Request Body:**
```json
{
  "fullName": "Pranav Sharma",
  "email": "pranav.210029@kiet.edu",
  "universityRollNo": "2100290100045",
  "department": "CSE",
  "year": 3,
  "section": "A",
  "phoneNumber": "9876543210",
  "password": "SecurePassword123!",
  "confirmPassword": "SecurePassword123!"
}
```
- **Response `201 Created`:**
```json
{
  "success": true,
  "emailDelivered": true,
  "requiresVerification": true,
  "message": "Registration successful! Please enter the 6-digit verification code sent to your email.",
  "data": {
    "user": {
      "id": "65b9e1234567890abcdef101",
      "fullName": "Pranav Sharma",
      "email": "pranav.210029@kiet.edu",
      "role": "Student",
      "department": "CSE",
      "isEmailVerified": false
    }
  }
}
```

### 2.2 Verify College Email (6-Digit OTP)
- **Method & Route:** `POST /api/v1/auth/verify-email`
- **Access Level:** Public (IP + Account Rate Limited)
- **Request Body:** `{ "email": "pranav.210029@kiet.edu", "otp": "482910" }`
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Email verified successfully! You can now sign in to your EventNest account.",
  "data": { "isEmailVerified": true, "email": "pranav.210029@kiet.edu" }
}
```

### 2.3 Resend Verification OTP
- **Method & Route:** `POST /api/v1/auth/resend-verification`
- **Access Level:** Public (60s Cooldown + Hourly Account Cap)
- **Request Body:** `{ "email": "pranav.210029@kiet.edu" }`
- **Response `200 OK`:** `{ "success": true, "emailDelivered": true, "cooldownSeconds": 60, "message": "A new 6-digit verification code has been sent to your email." }`

### 2.4 User Login
- **Method & Route:** `POST /api/v1/auth/login`
- **Access Level:** Public (Rate limit: 5 requests / 15m)
- **Request Body:**
```json
{
  "email": "pranav.210029@kiet.edu",
  "password": "SecurePassword123!"
}
```
- **Response `200 OK` (Sets `refreshToken` HttpOnly cookie):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "65b9e1234567890abcdef101",
      "fullName": "Pranav Sharma",
      "email": "pranav.210029@kiet.edu",
      "role": "Student",
      "department": "CSE",
      "isEmailVerified": true
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

### 2.5 Get Current User (`/me`)
- **Method & Route:** `GET /api/v1/auth/me`
- **Access Level:** Authenticated (Any role)
- **Response `200 OK`:** Returns current user profile without password or token hashes.

### 2.6 Refresh Access Token (Token Rotation)
- **Method & Route:** `POST /api/v1/auth/refresh-token`
- **Access Level:** Public (Requires `refreshToken` cookie)
- **Behavior:** Verifies hash, issues new access token, generates new refresh token, saves new hash, sets new cookie. Detects reuse.
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

### 2.7 Logout (Session Revocation)
- **Method & Route:** `POST /api/v1/auth/logout`
- **Access Level:** Public/Authenticated
- **Behavior:** Marks the matching `Session` document `isRevoked: true` in MongoDB and clears the `refreshToken` cookie (immediately invalidating both refresh and `sid`-bound access tokens).
- **Response `200 OK`:** `{ "success": true, "message": "Logged out successfully" }`

### 2.8 Change Password
- **Method & Route:** `PUT /api/v1/auth/change-password`
- **Access Level:** Authenticated
- **Request Body:** `{ "currentPassword": "...", "newPassword": "..." }`
- **Behavior:** Updates password hash and revokes all active refresh tokens.
- **Response `200 OK`:** `{ "success": true, "message": "Password changed successfully" }`

---

## 3. User Profile Endpoints (`/users`)

### 3.1 Get Profile
- **Method & Route:** `GET /api/v1/users/profile`
- **Access Level:** Authenticated

### 3.2 Update Profile
- **Method & Route:** `PUT /api/v1/users/profile`
- **Access Level:** Authenticated
- **Allowed Fields:** `fullName`, `phoneNumber`, `avatarUrl`, `section`, `year` (Role and email are immutable).

---

## 4. Events Management Endpoints (`/events`)

### 4.1 List Public Events (Discovery)
- **Method & Route:** `GET /api/v1/events`
- **Access Level:** Public
- **Visibility Guard:** Filtered automatically to `{ status: { $in: ['APPROVED', 'ONGOING', 'COMPLETED'] } }`.
- **Query Parameters:** `page`, `limit`, `category`, `search`, `upcoming=true|false`.
- **Response `200 OK`:** Returns array of events with populated venue metadata.

### 4.2 Get Event By ID or Slug
- **Method & Route:** `GET /api/v1/events/:id` or `GET /api/v1/events/slug/:slug`
- **Access Level:** Public
- **Visibility Guard:** If event is `DRAFT`, `PENDING_APPROVAL`, or `REJECTED`, returns `404 Not Found` unless the requesting user is the creator Organizer or an Admin.

### 4.3 Create Event Proposal
- **Method & Route:** `POST /api/v1/events`
- **Access Level:** Organizer or Admin
- **Request Body:**
```json
{
  "title": "InnoHacks 2026",
  "category": "Hackathon",
  "department": "Innogeeks / CSE",
  "venueId": "65b9e34567890abcdef103",
  "description": "24-hour campus hackathon fostering innovation in AI and Web3...",
  "bannerUrl": "https://images.unsplash.com/photo-1504384308090-c894fdcc538d",
  "startDate": "2026-12-10T09:00:00.000Z",
  "endDate": "2026-12-11T12:00:00.000Z",
  "registrationDeadline": "2026-12-08T23:59:59.000Z",
  "maxCapacity": 200,
  "tags": ["AI", "Hackathon", "Web3"],
  "eligibility": "Open to all KIET students",
  "facultyCoordinatorName": "Dr. Arun Kumar",
  "facultyCoordinatorPhone": "9876501234"
}
```
- **Response `201 Created`:** Status initialized to `PENDING_APPROVAL`.

### 4.4 Update Proposal
- **Method & Route:** `PUT /api/v1/events/:id`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Restriction:** Allowed only if status is `DRAFT` or `PENDING_APPROVAL`.

### 4.5 Submit Draft Proposal for Approval
- **Method & Route:** `PATCH /api/v1/events/:id/submit`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Restriction:** Allowed only if status is `DRAFT`.
- **Behavior:** Validates that all required fields are complete, then transitions status from `DRAFT` to `PENDING_APPROVAL` and dispatches review alerts to College Admins.
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Draft proposal successfully submitted for Admin approval.",
  "data": {
    "id": "65b9e4567890abcdef104",
    "title": "InnoHacks 2026",
    "status": "PENDING_APPROVAL"
  }
}
```

### 4.6 Resubmit Rejected Proposal
- **Method & Route:** `PUT /api/v1/events/:id/resubmit`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Restriction:** Allowed only if status is `REJECTED`.
- **Behavior:** Updates fields, increments `resubmissionCount`, clears `rejectionRemarks`, transitions status back to `PENDING_APPROVAL`.
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Proposal revised and resubmitted for Admin review.",
  "data": { "id": "...", "status": "PENDING_APPROVAL", "resubmissionCount": 1 }
}
```

### 4.7 Cancel / Delete Event
- **Method & Route:** `DELETE /api/v1/events/:id`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Behavior:** Marks event `CANCELLED` and notifies registered attendees.

### 4.8 Get Organizer's Own Events
- **Method & Route:** `GET /api/v1/events/my-events`
- **Access Level:** Organizer or Admin
- **Query Parameters:** `status=ALL|DRAFT|PENDING_APPROVAL|APPROVED|REJECTED`

### 4.9 Broadcast Announcement
- **Method & Route:** `POST /api/v1/events/:id/announcements`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Request Body:** `{ "title": "Venue Change", "message": "Reporting time updated to 8:30 AM." }`
- **Behavior:** Dispatches notifications to all registered students.

### 4.10 Get Event Turnout Analytics
- **Method & Route:** `GET /api/v1/events/:id/analytics`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Response `200 OK`:** Total registered, total checked in, turnout percentage, department breakdown.

---

## 5. Campus Venues Management (`/venues`)

### 5.1 List All Venues
- **Method & Route:** `GET /api/v1/venues`
- **Access Level:** Public / Authenticated

### 5.2 Create Campus Venue
- **Method & Route:** `POST /api/v1/venues`
- **Access Level:** Admin Only
- **Request Body:**
```json
{
  "name": "Auditorium Block A",
  "block": "Block A",
  "capacity": 650,
  "amenities": ["Projector", "Air Conditioning", "Audio System", "WiFi"]
}
```
- **Response `201 Created`**

### 5.3 Update Venue
- **Method & Route:** `PUT /api/v1/venues/:id`
- **Access Level:** Admin Only

### 5.4 Check Venue Availability (Interval Collision Query)
- **Method & Route:** `GET /api/v1/venues/:id/availability`
- **Access Level:** Authenticated
- **Query Parameters:** `startDate=2026-12-10T09:00:00Z&endDate=2026-12-11T12:00:00Z&excludeEventId=...`
- **Query Logic:** Evaluates $S_1 < E_2 \land E_1 > S_2$.
- **Response `200 OK`:**
```json
{
  "success": true,
  "isAvailable": false,
  "conflictingEvent": {
    "id": "65b9e234567890abcdef102",
    "title": "National Seminar on Robotics",
    "startDate": "2026-12-10T08:00:00.000Z",
    "endDate": "2026-12-10T14:00:00.000Z"
  }
}
```

---

## 6. Admin Governance & Review Endpoints (`/admin`)

### 6.1 List Proposals for Review
- **Method & Route:** `GET /api/v1/admin/proposals`
- **Access Level:** Admin Only
- **Query Parameters:** `status=PENDING_APPROVAL|REJECTED|APPROVED`, `page=1`, `limit=10`

### 6.2 Review Proposal (Approve / Reject)
- **Method & Route:** `PATCH /api/v1/admin/proposals/:id/review`
- **Access Level:** Admin Only
- **Transaction Guarantee:** Executes within a MongoDB transaction. Re-evaluates venue conflict before approval.
- **Request Body (Approval):**
```json
{
  "action": "APPROVED",
  "remarks": "Approved. Maintain campus decorum."
}
```
*(Or Rejection):*
```json
{
  "action": "REJECTED",
  "remarks": "Auditorium Block A is booked for semester examinations on this date."
}
```
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "Event proposal has been APPROVED.",
  "data": {
    "eventId": "65b9e4567890abcdef104",
    "status": "APPROVED",
    "reviewedAt": "2026-11-29T18:15:00.000Z"
  }
}
```

### 6.3 List Users
- **Method & Route:** `GET /api/v1/admin/users`
- **Access Level:** Admin Only
- **Query Parameters:** `search`, `role`, `department`, `page`, `limit`

### 6.4 Update User Role (Promotion / Demotion)
- **Method & Route:** `PATCH /api/v1/admin/users/:id/role`
- **Access Level:** Admin Only
- **Request Body:** `{ "role": "Organizer" }`
- **Response `200 OK`:**
```json
{
  "success": true,
  "message": "User role updated successfully to Organizer",
  "data": { "userId": "...", "role": "Organizer" }
}
```

### 6.5 Toggle User Status (Deactivate / Reactivate)
- **Method & Route:** `PATCH /api/v1/admin/users/:id/status`
- **Access Level:** Admin Only
- **Request Body:** `{ "isActive": false }`
- **Behavior:** When `isActive` is set to `false`, the user's active refresh tokens are revoked.

### 6.6 Institutional Analytics KPIs
- **Method & Route:** `GET /api/v1/admin/analytics/overview`
- **Access Level:** Admin Only
- **Response `200 OK`:** Total events, total registrations, total check-ins, average attendance rate, department breakdown.

---

## 7. Registration & QR Pass Endpoints (`/registrations`)

### 7.1 Register for Event (ACID Transaction)
- **Method & Route:** `POST /api/v1/registrations/events/:eventId`
- **Access Level:** Authenticated (Student role with verified email)
- **Pre-Conditions:** `isEmailVerified === true`, `event.status === 'APPROVED'`, `now <= registrationDeadline`, `registeredCount < maxCapacity`.
- **Response `201 Created`:**
```json
{
  "success": true,
  "message": "Registration confirmed! Your QR Pass is ready.",
  "data": {
    "registration": {
      "id": "65b9e567890abcdef105",
      "ticketNumber": "KIET-26-EVT02-0143",
      "eventId": "65b9e234567890abcdef102",
      "status": "REGISTERED",
      "registeredAt": "2026-11-29T18:20:00.000Z",
      "qrPayload": {
        "regId": "65b9e567890abcdef105",
        "eventId": "65b9e234567890abcdef102",
        "studentRoll": "2100290100045",
        "hash": "7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069"
      }
    }
  }
}
```

### 7.2 Cancel Registration (ACID Transaction)
- **Method & Route:** `DELETE /api/v1/registrations/events/:eventId`
- **Access Level:** Authenticated (Student role)
- **Pre-Condition:** `now <= registrationDeadline`.
- **Behavior:** Sets status to `CANCELLED` and decrements `event.registeredCount` by 1.
- **Response `200 OK`:** `{ "success": true, "message": "Registration cancelled successfully" }`

### 7.3 Get Student's "My Passes"
- **Method & Route:** `GET /api/v1/registrations/my-passes`
- **Access Level:** Authenticated (Student role)
- **Query Parameters:** `status=ALL|REGISTERED|ATTENDED|CANCELLED`

### 7.4 Get Event Attendee Roster
- **Method & Route:** `GET /api/v1/registrations/events/:eventId/roster`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Query Parameters:** `search`, `status=ALL|REGISTERED|ATTENDED`, `page`, `limit`

### 7.5 Export Attendee Roster as CSV
- **Method & Route:** `GET /api/v1/registrations/events/:eventId/export-csv`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Response `200 OK`:** CSV stream (`Content-Type: text/csv`).

---

## 8. Live Gate Scanner & Check-in (`/registrations`)

### 8.1 In-Browser Camera QR Check-in
- **Method & Route:** `POST /api/v1/registrations/events/:eventId/scan-qr`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Request Body:**
```json
{
  "qrPayload": {
    "regId": "65b9e567890abcdef105",
    "eventId": "65b9e234567890abcdef102",
    "studentRoll": "2100290100045",
    "hash": "7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069"
  }
}
```
- **Responses:**
  - **`200 OK` (VALID):**
    ```json
    {
      "success": true,
      "status": "VALID",
      "message": "Check-in successful! Welcome Pranav Sharma.",
      "attendee": {
        "name": "Pranav Sharma",
        "rollNo": "2100290100045",
        "department": "CSE",
        "checkedInAt": "2026-12-10T09:12:34.000Z"
      }
    }
    ```
  - **`409 Conflict` (DUPLICATE):**
    ```json
    {
      "success": false,
      "status": "DUPLICATE",
      "message": "Pass already checked in at 09:12 AM.",
      "attendee": { "name": "Pranav Sharma", "checkedInAt": "2026-12-10T09:12:34.000Z" }
    }
    ```
  - **`400 Bad Request` (INVALID / OUTSIDE WINDOW):**
    ```json
    {
      "success": false,
      "status": "INVALID",
      "message": "Gate check-in is only permitted between 08:00 AM and 12:00 PM on event day."
    }
    ```

### 8.2 Fallback Manual Check-in by Roll Number
- **Method & Route:** `POST /api/v1/registrations/events/:eventId/manual-checkin`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Request Body:** `{ "universityRollNo": "2100290100045" }`
- **Response `200 OK`**

---

## 9. Feedback & Notification Endpoints

### 9.1 Submit Event Feedback
- **Method & Route:** `POST /api/v1/feedback/events/:eventId`
- **Access Level:** Authenticated (Student who marked `ATTENDED`)
- **Request Body:**
```json
{
  "rating": 5,
  "comment": "Excellent technical mentorship and problem statements.",
  "isAnonymous": false
}
```
- **Response `201 Created`**

### 9.2 Get Event Feedback Summary
- **Method & Route:** `GET /api/v1/feedback/events/:eventId`
- **Access Level:** Organizer (Ownership Enforced) or Admin
- **Response `200 OK`:** Aggregated score, rating distribution (1-5), and reviews list.

### 9.3 Get User Notifications
- **Method & Route:** `GET /api/v1/notifications?filter=ALL|UNREAD&page=1&limit=20`
- **Access Level:** Authenticated (Any role)
- **Response `200 OK`:** Paginated unread/all notifications with `unreadCount`.

### 9.4 Mark Notification as Read
- **Method & Route:** `PATCH /api/v1/notifications/:id/read`
- **Access Level:** Authenticated (Recipient only)

### 9.5 Mark All Notifications as Read
- **Method & Route:** `PATCH /api/v1/notifications/read-all`
- **Access Level:** Authenticated

---

## 10. Clubs, Invitations, Media Ownership, Team Scopes & Governance Endpoints

### 10.1 Club Directory & Protected Member Roster
- `GET /api/v1/clubs` — Public active clubs directory (`status=ACTIVE`, optional search).
- `GET /api/v1/clubs/:id` — Public club details (name, logo, description, upcoming public events; no private roster).
- `GET /api/v1/clubs/:id/events` — Public upcoming/approved events for a club.
- `GET /api/v1/clubs/:id/members` — **Protected (`verifyToken` + Scoped Club Head / Admin RBAC)**. Supports pagination & search; returns minimal membership fields only.
- `PATCH /api/v1/clubs/:id/members/:userId` & `DELETE /api/v1/clubs/:id/members/:userId` — Update or revoke club membership (Club Head / Admin).

### 10.2 Organizer & Volunteer Invitations
- `POST /api/v1/invitations` — Create scoped invitation (`CLUB_HEAD`, `ORGANIZER`, `TEMP_ORGANIZER`, `VOLUNTEER`) with optional `assignedEvents` & `membershipExpiresAt`.
- `POST /api/v1/invitations/:id/accept` — Transactional atomic acceptance; preserves `Student` role while granting scoped capabilities.
- `POST /api/v1/invitations/:id/decline` / `DELETE /api/v1/invitations/:id` — Decline or revoke pending invitation.
- `POST /api/v1/invitations/:id/resend` — Resend invitation email with updated `lastSentAt`.

### 10.3 Event Team Assignments & Media Ownership
- `GET /api/v1/events/:id/team`, `POST /api/v1/events/:id/team`, `DELETE /api/v1/events/:id/team/:assignmentId` — Manage event-scoped `TEMP_ORGANIZER` / `VOLUNTEER` team assignments.
- `PATCH /api/v1/events/:id/media` — Update event banner/gallery using verified `MediaAsset` ownership; safely cleans up replaced unreferenced assets post-save.
- `POST /api/v1/media/upload` & `DELETE /api/v1/media` — Authenticated, magic-byte & dimension validated Cloudinary uploads and resource-scoped deletions (`409 Conflict` if referenced).

### 10.4 Dynamic Campus Config & Audit Logs
- `GET /api/v1/config` — Public institutional configuration (courses, departments, years, sections, categories, eligibility rules, `branding.collegeLogoUrl`).
- `PUT /api/v1/admin/config` — Admin-only dynamic campus config & branding update.
- `GET /api/v1/admin/audit-logs` — Admin-only paginated governance, email delivery (`EmailDeliveryLog`), and approval logs.
