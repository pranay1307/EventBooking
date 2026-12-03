# EventNest — Scoped Role & Permission Matrix (`GC-005`)

**Architecture Principle:** Deny-by-default. Institutional roles (`Student`, `Organizer`, `Admin`) are separated from scoped club and event capabilities (`ClubMembership` + `Event.teamAssignments`), validated dynamically on every protected request in `server/src/services/authorizationService.js` and `server/src/middlewares/ownershipMiddleware.js`.

---

## 1. Role Definitions

| Role / Capability | Description | Institutional `User.role` |
| :--- | :--- | :--- |
| **Student** | Verified student account; retains discovery, registration, digital ticket, notification, and eligible feedback access regardless of added organizing scopes. | `Student` (or any verified user) |
| **Club Organizer** | Active, unexpired `ORGANIZER` member of a specific active Club/Society or unexpired Temporary Organizing Team. | `Student` or `Organizer` + `ClubMembership(ORGANIZER)` |
| **Club Head** | Appointed lead of a specific Club/Society or Temporary Team (`Club.heads` + `ClubMembership(CLUB_HEAD)`). Manages team members, invitations, club branding, and club events. | `Student` or `Organizer` + `Club.heads` |
| **Temporary Event Organizer** | Time-bound `TEMP_ORGANIZER` scoped via `ClubMembership.assignedEvents` or `Event.teamAssignments` with `expiresAt`. Access revokes immediately upon expiry or revocation. | `Student` or `Organizer` + scoped assignment |
| **Attendance Volunteer** | Scoped `VOLUNTEER` assigned to a club or specific events (`SCAN_ATTENDANCE` only). Cannot create/edit/cancel events, upload/delete media, invite users, or export CSV unless explicitly granted `EXPORT_CSV`. | `Student` or `Organizer` + `VOLUNTEER` |
| **Admin** | Institutional administrator (`ROLES.ADMIN`). Full campus governance, venue management, proposal approval/rejection, club creation, head appointment, campus config, and audit oversight. | `Admin` |

---

## 2. Operation Permission Matrix

Legend: `YES` = Permitted globally · `SCOPED` = Permitted only for authorized, active, unexpired club/event · `EXPLICIT` = Permitted only if explicitly granted in `permissions[]` · `NO` = Denied (`403`)

| Operation | Endpoint Pattern | Student | Attendance Volunteer | Temp Event Organizer | Club Organizer | Club Head | Admin |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Explore public events & clubs** | `GET /events`, `GET /clubs` | YES | YES | YES | YES | YES | YES |
| **Register / Cancel / View My Tickets** | `POST/DELETE /registrations/events/:id`, `GET /my-passes` | YES | YES | YES | YES | YES | YES |
| **Manage Notifications (Own)** | `GET/PATCH /notifications/*` | YES | YES | YES | YES | YES | YES |
| **Submit Completed-Event Feedback** | `POST /feedback/events/:eventId` | Attender only | Attender only | Attender only | Attender only | Attender only | Attender only |
| **Respond to Team Invitations (Own)** | `GET /invitations/my`, `POST /invitations/:id/{accept,decline}` | YES | YES | YES | YES | YES | YES |
| **View / Edit Club Event Proposal** | `GET/PUT/PATCH /events/:id` (draft/pending/rejected) | NO | NO | SCOPED | SCOPED | SCOPED | YES |
| **Create Club Event Proposal** | `POST /events` (with `clubId`) | NO | NO | NO | SCOPED (active club) | SCOPED (active club) | YES |
| **Create Independent Event** | `POST /events` (no `clubId`) | NO | NO | NO | Institutional Organizer only | Institutional Organizer only | YES |
| **Cancel Event** | `DELETE /events/:id` | NO | NO | NO | SCOPED | SCOPED | YES |
| **Upload / Delete Event Media** | `POST /media/upload`, `POST /media/gallery`, `DELETE /media` | NO | NO | SCOPED | SCOPED | SCOPED | YES |
| **Upload / Delete Club Logo** | `POST /media/upload?type=club-logo`, `PUT /clubs/:id` | NO | NO | NO | NO | SCOPED | YES |
| **Upload Campus Logo** | `POST /media/upload?type=campus-logo` | NO | NO | NO | NO | NO | YES |
| **Send Announcements / View History** | `POST/GET /events/:id/announcements` | NO | NO | SCOPED | SCOPED | SCOPED | YES |
| **View Event Analytics** | `GET /events/:id/analytics` | NO | NO | SCOPED | SCOPED | SCOPED | YES |
| **View Event Roster** | `GET /registrations/events/:eventId/roster` | NO | EXPLICIT | SCOPED | SCOPED | SCOPED | YES |
| **Export Participant CSV** | `GET /registrations/events/:eventId/export-csv` | NO | EXPLICIT | EXPLICIT | SCOPED | SCOPED | YES |
| **Gate QR Scan / Manual Check-in** | `POST /registrations/events/:eventId/{scan-qr,manual-checkin}` | NO | SCOPED (event + window + unexpired) | SCOPED | SCOPED | SCOPED | YES |
| **Assign / Revoke Event Team** | `POST/DELETE /events/:id/team` | NO | NO | NO | SCOPED | SCOPED | YES |
| **View Club Private Member Roster** | `GET /clubs/:id/members` | NO | NO | NO | SCOPED (minimal fields) | SCOPED | YES |
| **Invite / Manage / Revoke Club Members** | `POST /invitations`, `PATCH/DELETE /clubs/:id/members/:userId` | NO | NO | NO | NO | SCOPED | YES |
| **Create Club / Toggle Club Status** | `POST /clubs`, `PATCH /clubs/:id/status` | NO | NO | NO | NO | NO | YES |
| **Appoint / Revoke Club Head** | `POST/DELETE /clubs/:id/heads` | NO | NO | NO | NO | NO | YES |
| **Approve / Reject Event Proposals** | `PATCH /admin/proposals/:id/review` | NO | NO | NO | NO | NO | YES |
| **Manage Venues** | `POST/PUT /venues` | NO | NO | NO | NO | NO | YES |
| **Manage Users (Role / Suspend / Reactivate)** | `GET /admin/users`, `PATCH /admin/users/:id/*` | NO | NO | NO | NO | NO | YES |
| **Campus Configuration & Institutional Analytics & Audit Logs** | `PUT /admin/config`, `GET /admin/analytics/overview`, `GET /admin/audit-logs` | NO | NO | NO | NO | NO | YES |

---

## 3. Enforcement Safeguards

1. **Real-Time Expiration Checks:** Every authorization check evaluates `Club.status === 'ACTIVE'`, `Club.validUntil > now`, `ClubMembership.status === 'ACTIVE'`, `ClubMembership.expiresAt > now`, and `Event.teamAssignments[].expiresAt > now` at request time (never relying on TTL cleanup).
2. **Immediate Revocation:** Deactivating a club, revoking a Club Head, revoking a ClubMembership, revoking an event assignment, or suspending a user takes effect on the very next HTTP request.
3. **Media Ownership & Reference Guard:** `MediaAsset` tracks uploader, asset type, resource binding, and active references across `Event`, `Club`, and `CampusConfig`. Deletion requires resource ownership and zero active references (`409` if still referenced).
4. **Prevent Arbitrary Assignment:** Clients cannot inject `organizerRef` on event creation/editing or switch `clubRef` to an unauthorized/inactive/expired club.
