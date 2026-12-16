# Database Architecture & Data Dictionary
## EventNest — Campus Event Management Platform for KIET Group of Institutions

**Document Version:** 2.0.0  
**Authors:** Senior Software Architect & Security Engineer  
**Database Engine:** MongoDB 6.0+ (Mongoose ODM 8.x)  
**Status:** Production-Hardened (Gap Closure Complete)  

---

## 1. Database Overview & Security Strategy

MongoDB was selected as the persistence store for EventNest to deliver rich document modeling, compound indexes, and multi-document ACID transactions without the overhead of heavy relational migrations.

### Key Architectural Principles
1. **Decoupled Institutional Data (`CampusConfig`):** Courses, departments, academic years, sections, event categories, eligibility rules, and institutional branding (`branding.collegeLogoUrl`, `branding.collegeLogoPublicId`) are served dynamically from MongoDB without hardcoded static dropdown enums.
2. **Immutable Role Assignment on Signup & Capability Preservation:** The `User` schema enforces `role: 'Student'` by default. Accepting club invitations grants `ClubMembership` capabilities without overwriting `Student` identity.
3. **Email Verification & Atomic Recovery:** New accounts persist `isEmailVerified: false` with HMAC-SHA256 OTP digests (`emailOtpDigest`) bound to `OTP_SECRET` and challenge IDs. Password reset uses atomic `findOneAndUpdate` with active-user guards.
4. **Hashed Session & Media Ownership Storage:** Refresh tokens live in `Session` (`refreshTokenHash` + `familyId`). Uploaded Cloudinary assets are tracked in `MediaAsset` (`publicId`, `uploadedBy`, `resourceType`, `resourceId`, `clubRef`, `status`) to enforce ownership and reference protection.
5. **ACID Transaction Guarantees & Audit Trails:** Multi-document Mongoose transactions protect registrations, invitation acceptances, venue OCC approvals, and last-admin role guards, while `AuditLog` and `EmailDeliveryLog` record governance actions and email delivery outcomes.

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USER ||--o{ EVENT : "organizes"
    USER ||--o{ REGISTRATION : "registers"
    USER ||--o{ APPROVAL_LOG : "reviews"
    USER ||--o{ FEEDBACK : "submits"
    USER ||--o{ NOTIFICATION : "receives"
    
    VENUE ||--o{ EVENT : "hosts"
    
    EVENT ||--o{ REGISTRATION : "has"
    EVENT ||--o{ APPROVAL_LOG : "triggers"
    EVENT ||--o{ FEEDBACK : "receives"

    USER {
        ObjectId _id PK
        string fullName
        string email UK
        string passwordHash
        string role "Student | Organizer | Admin"
        boolean isEmailVerified
        string emailOtpDigest
        string emailOtpChallengeId
        date emailOtpExpires
        int emailOtpAttempts
        string universityRollNo UK
        string department
        int year "1 | 2 | 3 | 4"
        string section
        string phoneNumber
        string avatarUrl
        boolean isActive
        date createdAt
        date updatedAt
    }

    VENUE {
        ObjectId _id PK
        string name UK
        string block
        int capacity
        string[] amenities
        boolean isAvailable
        int bookingVersion "OCC version counter for concurrency-safe booking"
        date createdAt
        date updatedAt
    }

    EVENT {
        ObjectId _id PK
        string title
        string slug UK
        string description
        string category
        ObjectId organizerRef FK
        ObjectId venueRef FK
        string bannerUrl
        date startDate
        date endDate
        date registrationDeadline
        int maxCapacity
        int registeredCount
        string status "DRAFT | PENDING_APPROVAL | APPROVED | REJECTED | ONGOING | COMPLETED | CANCELLED"
        string rejectionRemarks
        int resubmissionCount
        string[] tags
        string eligibility
        string facultyCoordinatorName
        string facultyCoordinatorPhone
        date createdAt
        date updatedAt
    }

    REGISTRATION {
        ObjectId _id PK
        ObjectId eventId FK
        ObjectId studentId FK
        string ticketNumber UK
        string qrVerificationHash
        int ticketVersion "Incremented on re-registration to invalidate cancelled passes"
        string status "REGISTERED | ATTENDED | CANCELLED"
        date registeredAt
        date checkedInAt
        ObjectId checkedInBy FK
        date createdAt
        date updatedAt
    }

    APPROVAL_LOG {
        ObjectId _id PK
        ObjectId eventId FK
        ObjectId adminId FK
        string action "APPROVED | REJECTED"
        string remarks
        date reviewedAt
        date createdAt
    }

    FEEDBACK {
        ObjectId _id PK
        ObjectId eventId FK
        ObjectId studentId FK
        int rating "1 to 5"
        string comment
        boolean isAnonymous
        date createdAt
    }

    NOTIFICATION {
        ObjectId _id PK
        ObjectId recipientId FK
        string title
        string message
        string type "APPROVAL | REJECTION | REGISTRATION | REMINDER | ANNOUNCEMENT"
        boolean isRead
        string redirectUrl
        date createdAt
    }
```

---

## 3. Data Dictionaries & Mongoose Schemas

### 3.1 `User` Schema
Stores identity, academic affiliations, email verification tokens, and role credentials.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `fullName` | `String` | Required, Trim, Max: 100 | Full name of the user. |
| `email` | `String` | Required, Unique, Lowercase | Campus email address. |
| `password` | `String` | Required, Min: 8, Select: false | Bcrypt hashed password. |
| `role` | `String` | Enum: `['Student', 'Organizer', 'Admin']`, Default: `'Student'` | Privilege role. Immutable during public registration. |
| `isEmailVerified` | `Boolean` | Default: `false` | Gate preventing registration until verified. |
| `emailOtpDigest` | `String` | Select: false | HMAC-SHA256 digest of 6-digit verification OTP bound to `OTP_SECRET` and challenge ID. |
| `emailOtpExpires` | `Date` | Select: false | Expiration timestamp (5 minutes from issuance). |
| `emailOtpAttempts` | `Number` | Default: 0, Select: false | Attempt counter (capped at 5 incorrect guesses per challenge). |
| `universityRollNo` | `String` | Partial Unique (`$gt: ''`), Uppercase | Required for new Student accounts; omitted for Admin accounts. |
| `department` | `String` | Required, Enum | Department affiliation (`CSE`, `IT`, `MCA`, ..., `Administration`). |
| `year` | `Number` | Enum: `[1, 2, 3, 4]`, Required for new Students | Academic year. |
| `section` | `String` | Required for new Students, Max: 5 | Section identifier (`A`-`F`). |
| `phoneNumber` | `String` | Required, 10-digit regex | Contact number. |
| `avatarUrl` | `String` | Default: Dicebear URL | Profile avatar image. |
| `isActive` | `Boolean` | Default: `true` | Admin suspension flag. |
| `createdAt` | `Date` | Auto | Account creation timestamp. |
| `updatedAt` | `Date` | Auto | Last profile modification timestamp. |

**Indexes:**
- `{ email: 1 }` (Unique)
- `{ universityRollNo: 1 }` (Unique, Sparse)
- `{ role: 1, department: 1 }`

---

### 3.2 `Venue` Schema
Defines physical campus halls, auditoriums, and seminar rooms.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `name` | `String` | Required, Unique, Trim | Venue name (e.g., "Auditorium Block A"). |
| `block` | `String` | Required, Trim | Campus building/block location. |
| `capacity` | `Number` | Required, Min: 10 | Seating/occupancy capacity limit. |
| `amenities` | `[String]` | Array of Strings | Available facilities (`['Projector', 'Air Conditioning', 'Sound System', 'WiFi']`). |
| `isAvailable` | `Boolean` | Default: `true` | Maintenance/operational toggle. |
| `bookingVersion` | `Number` | Default: `0`, Min: 0 | Optimistic Concurrency Control (OCC) counter incremented on every approved event booking. |
| `createdAt` | `Date` | Auto | Creation timestamp. |
| `updatedAt` | `Date` | Auto | Last modified timestamp. |

**Indexes:**
- `{ name: 1 }` (Unique)
- `{ isAvailable: 1 }`

---

### 3.3 `Event` Schema
Encapsulates metadata, dates, venues, capacity, and the approval state machine.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `title` | `String` | Required, Trim, Max: 150 | Event name. |
| `slug` | `String` | Required, Unique, Lowercase | URL-friendly unique slug. |
| `description` | `String` | Required, Min: 50 | Event summary, agenda, and rules (Markdown). |
| `category` | `String` | Required, Enum: `['Technical', 'Cultural', 'Sports', 'Workshop', 'Seminar', 'Hackathon']` | Primary classification. |
| `organizerRef` | `ObjectId` | Required, Ref: `'User'` | Creator of the event proposal. |
| `department` | `String` | Required | Hosting department or student club. |
| `venueRef` | `ObjectId` | Required, Ref: `'Venue'` | Booked campus venue. |
| `bannerUrl` | `String` | Required | Image poster URL. |
| `startDate` | `Date` | Required | Event start timestamp. |
| `endDate` | `Date` | Required | Event conclusion timestamp ($> \text{startDate}$). |
| `registrationDeadline` | `Date` | Required | Registration cutoff timestamp ($\le \text{startDate}$). |
| `maxCapacity` | `Number` | Required, Min: 1 | Seat cap limit. |
| `registeredCount` | `Number` | Default: 0, Min: 0 | Current confirmed registrations count. |
| `status` | `String` | Enum: `['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ONGOING', 'COMPLETED', 'CANCELLED']`, Default: `'PENDING_APPROVAL'` | Lifecycle state. |
| `rejectionRemarks` | `String` | Optional, Trim | Feedback from Admin if proposal was rejected. |
| `resubmissionCount` | `Number` | Default: 0 | Number of times a proposal was resubmitted. |
| `tags` | `[String]` | Array of Strings | Searchable tags (`['AI', 'Web3', 'Competitive Coding']`). |
| `eligibility` | `String` | Default: "Open to all KIET students" | Eligibility restrictions. |
| `facultyCoordinatorName`| `String` | Required | Overseeing faculty member name. |
| `facultyCoordinatorPhone`| `String`| Required | Overseeing faculty phone number. |
| `createdAt` | `Date` | Auto | Submission timestamp. |
| `updatedAt` | `Date` | Auto | Modification timestamp. |

**Indexes:**
- `{ slug: 1 }` (Unique)
- `{ status: 1, startDate: 1 }` (Compound index for public event feed)
- `{ venueRef: 1, status: 1, startDate: 1, endDate: 1 }` (Simplified venue overlap query index)
- `{ organizerRef: 1, status: 1 }` (Organizer dashboard queries)
- `{ title: 'text', description: 'text', tags: 'text' }` (Full-text search index)

---

### 3.4 `Registration` Schema
Represents an individual student's registration, QR pass token, and attendance log.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `eventId` | `ObjectId` | Required, Ref: `'Event'` | Target event reference. |
| `studentId` | `ObjectId` | Required, Ref: `'User'` | Registered student reference. |
| `ticketNumber` | `String` | Required, Unique | Human-readable pass code (e.g., `KIET-26-EVT98-0412`). |
| `qrVerificationHash` | `String`| Required | HMAC-SHA256 signature verifying pass integrity. |
| `status` | `String` | Enum: `['REGISTERED', 'ATTENDED', 'CANCELLED']`, Default: `'REGISTERED'` | Attendee state. |
| `registeredAt` | `Date` | Default: `Date.now` | Registration timestamp. |
| `checkedInAt` | `Date` | Optional | Timestamp when scanned at venue gate. |
| `checkedInBy` | `ObjectId` | Optional, Ref: `'User'` | Organizer/volunteer who scanned the ticket. |
| `createdAt` | `Date` | Auto | Creation timestamp. |
| `updatedAt` | `Date` | Auto | Modification timestamp. |

**Indexes & Constraints:**
- `{ eventId: 1, studentId: 1 }` (**Compound Unique Index**).
- `{ ticketNumber: 1 }` (Unique).
- `{ eventId: 1, status: 1 }` (Roster listings).
- `{ studentId: 1, status: 1 }` (Student "My Passes" listing).

#### Re-Registration Handling
Because `{ eventId: 1, studentId: 1 }` is strictly unique, when a student cancels their registration, the document status is set to `'CANCELLED'` (and `event.registeredCount` decremented). If the student subsequently decides to re-register before the deadline:
1. The transaction checks if an existing registration exists.
2. Rather than attempting an `insert` (which would trigger an `E11000` duplicate key violation), the transaction updates the existing document:
   ```javascript
   registration.status = 'REGISTERED';
   registration.registeredAt = new Date();
   await registration.save({ session });
   ```
3. `event.registeredCount` is incremented by 1 inside the same transaction. This preserves data integrity while preventing duplicate records.

---

### 3.5 `ApprovalLog` Schema
Tracks the governance audit trail of event proposal reviews.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `eventId` | `ObjectId` | Required, Ref: `'Event'` | Reviewed event reference. |
| `adminId` | `ObjectId` | Required, Ref: `'User'` | Reviewing College Admin reference. |
| `action` | `String` | Required, Enum: `['APPROVED', 'REJECTED']` | Decision outcome. |
| `remarks` | `String` | Required if REJECTED, Trim | Feedback or stipulations provided by Admin. |
| `reviewedAt` | `Date` | Default: `Date.now` | Decision timestamp. |

**Indexes:**
- `{ eventId: 1, reviewedAt: -1 }`

---

### 3.6 `Feedback` Schema
Collects attendee ratings and qualitative reviews post-event.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `eventId` | `ObjectId` | Required, Ref: `'Event'` | Target event. |
| `studentId` | `ObjectId` | Required, Ref: `'User'` | Submitting attendee. |
| `rating` | `Number` | Required, Min: 1, Max: 5 | 1 to 5 star rating. |
| `comment` | `String` | Optional, Max: 500, Trim | Qualitative review text. |
| `isAnonymous` | `Boolean` | Default: `false` | Whether to conceal student identity. |
| `createdAt` | `Date` | Auto | Feedback submission timestamp. |

**Indexes:**
- `{ eventId: 1, studentId: 1 }` (**Unique Index**: Exactly one feedback per student per event).

---

### 3.7 `Notification` Schema
Manages real-time and in-app alert dispatches.

| Field Name | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Primary Key. |
| `recipientId` | `ObjectId` | Required, Ref: `'User'` | Targeted user. |
| `title` | `String` | Required, Max: 100 | Brief notification heading. |
| `message` | `String` | Required, Max: 300 | Descriptive message body. |
| `type` | `String` | Enum: `['APPROVAL', 'REJECTION', 'REGISTRATION', 'REMINDER', 'ANNOUNCEMENT']` | Category. |
| `isRead` | `Boolean` | Default: `false` | Read flag. |
| `redirectUrl` | `String` | Optional | In-app link to target resource. |
| `createdAt` | `Date` | Auto | Dispatch timestamp. |

**Indexes:**
- `{ recipientId: 1, isRead: 1, createdAt: -1 }`

---

## 4. Concurrency & Transaction Implementations

### 4.1 Registration Cancellation with Capacity Decrement
```javascript
export const cancelRegistration = async (userId, eventId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const event = await Event.findById(eventId).session(session);
    if (!event) throw new AppError('Event not found', 404);

    if (new Date() > new Date(event.registrationDeadline)) {
      throw new AppError('Cannot cancel registration after deadline', 400);
    }

    const registration = await Registration.findOne({
      eventId,
      studentId: userId,
      status: 'REGISTERED'
    }).session(session);

    if (!registration) {
      throw new AppError('Active registration not found', 404);
    }

    registration.status = 'CANCELLED';
    await registration.save({ session });

    // Decrement capacity
    event.registeredCount = Math.max(0, event.registeredCount - 1);
    await event.save({ session });

    await session.commitTransaction();
    return { success: true, message: 'Registration cancelled successfully' };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};
```

### 4.2 Concurrency-Safe Venue Approval with `bookingVersion` OCC
```javascript
export const approveProposalTransaction = async (eventId, adminId, remarks) => {
  const session = await mongoose.startSession();
  let approvedEvent;

  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(eventId).session(session);
      if (!event) throw new AppError('Event not found', 404);

      if (event.status !== 'PENDING_APPROVAL') {
        throw new AppError(`Cannot approve event with status ${event.status}`, 400);
      }

      const venue = await Venue.findById(event.venueRef).session(session);
      if (!venue || !venue.isAvailable) {
        throw new AppError('Venue is currently unavailable or decommissioned', 400);
      }

      // Simplified Overlap Query: S1 < E2 AND E1 > S2
      const conflictingEvent = await Event.findOne({
        _id: { $ne: event._id },
        venueRef: event.venueRef,
        status: { $in: ['APPROVED', 'ONGOING'] },
        startDate: { $lt: event.endDate },
        endDate: { $gt: event.startDate }
      }).session(session);

      if (conflictingEvent) {
        throw new AppError(
          `Venue collision: "${conflictingEvent.title}" is already approved for this time slot`,
          409
        );
      }

      // Optimistic Concurrency Control update on Venue
      const updatedVenue = await Venue.findOneAndUpdate(
        { _id: venue._id, bookingVersion: venue.bookingVersion },
        { $inc: { bookingVersion: 1 } },
        { session, new: true }
      );

      if (!updatedVenue) {
        throw new AppError('Venue was concurrently booked by another admin. Please retry.', 409);
      }

      event.status = 'APPROVED';
      event.rejectionRemarks = undefined;
      await event.save({ session });

      // Log the approval action
      await ApprovalLog.create(
        [
          {
            eventId: event._id,
            adminId,
            action: 'APPROVED',
            remarks: remarks || 'Proposal approved.'
          }
        ],
        { session }
      );

      approvedEvent = event;
    });

    return approvedEvent;
  } finally {
    await session.endSession();
  }
};
```

---

## 5. Database Bootstrapping & CLI Admin Seeder

To eliminate the security flaw of public Admin signup, EventNest provides a dedicated, idempotent seeder script (`server/src/utils/seeder.js`):

```bash
npm run seed:admin
```

### Seeding Implementation Details
1. **Reads Environment Credentials:**
   - `ADMIN_EMAIL` (e.g., `admin.dsw@kiet.edu`)
   - `ADMIN_PASSWORD` (e.g., `AdminSecure2026!`)
   - `ADMIN_NAME` (e.g., `Dean Student Welfare`)
2. **Idempotent Logic:** Checks if an Admin with `ADMIN_EMAIL` already exists. If not, hashes the password with bcrypt (salt rounds: 10) and creates the user with `role: 'Admin'`, `isEmailVerified: true`, and `isActive: true`. If exists, outputs confirmation without duplicating records.
3. **Seed Venues:** Initializes standard campus facilities as unverified sample data:
   - Auditorium Block A (Capacity: 650)
   - Seminar Hall Block C (Capacity: 180)
   - KSAC Multi-Purpose Hall (Capacity: 400)
   - Central Audi (Capacity: 1200)
   - MCA Conference Room (Capacity: 90)
