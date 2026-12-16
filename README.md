# EventNest

A centralized campus event management system built using the MERN stack. EventNest brings event discovery, registrations, venue scheduling, digital tickets and attendance management into a single web application.

Developed as an MCA Web Development-II project at KIET Group of Institutions. This is an academic project demonstration, not an official institutional service.

## Features

| Workspace | Features |
| --- | --- |
| Student | College email verification, event discovery, eligibility-based registration, QR passes, registration history, notifications and feedback. |
| Organizer | Event proposals, venue selection, media uploads, participant rosters, QR and manual check-in, CSV exports, announcements and attendance analytics. |
| Club Head | Club management, team invitations, scoped organizer permissions and temporary event assignments. |
| Admin | Event approval and amendments, venue management, clubs and societies, academic profile management, campus settings, analytics and audit logs. |

Approved events can be amended through an administrative review process. The existing approved event remains published until the proposed changes are approved.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT access tokens, rotating refresh tokens, email OTP |
| Email and media | Nodemailer, Gmail SMTP, Cloudinary |
| Attendance | HMAC-SHA256 signed QR passes, QR image/camera scanner |
| Testing | Node.js test runner, backend integration tests, ESLint |

## Architecture

```mermaid
flowchart LR
    U[Student / Organizer / Club Head / Admin] --> F[React frontend]
    F -->|REST API| B[Express backend]
    B --> D[(MongoDB Atlas)]
    B --> E[Nodemailer / SMTP]
    B --> M[Cloudinary]
```

The React frontend communicates with the Express REST API. The backend validates requests, applies role and event-specific authorization, and manages persistent data through Mongoose. Email delivery and image storage are handled through external services.

### Key implementation details

- **Authentication:** six-digit email OTP verification, short-lived JWT access tokens and rotating refresh tokens stored in HttpOnly cookies.
- **Authorization:** base account roles are combined with active club memberships and event assignments. Academic identity changes are restricted to administrators.
- **Registration:** MongoDB transactions coordinate seat reservations and cancellations to protect consistency.
- **Venue scheduling:** interval-overlap checks and optimistic concurrency control help prevent conflicting venue bookings.
- **Digital attendance:** signed QR payloads, ticket versioning and duplicate check-in prevention. Manual roll-number verification is available as a fallback.
- **Campus configuration:** administrators manage departments, courses, years, sections, event categories, branding and check-in windows.

## Getting started

### Prerequisites

- Node.js 22.12 or newer (recommended) and npm
- MongoDB Atlas or a MongoDB replica set that supports transactions
- SMTP credentials for email delivery and Cloudinary credentials for media uploads

### 1. Install dependencies

Clone the repository, open its root directory and run:

```bash
npm install
```

### 2. Configure environment variables

From the project root, copy the supplied environment templates. On Windows PowerShell:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

Use the existing `.env` files if they are already configured; do not overwrite them.

Update the server configuration with your own values:

| Settings | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB replica set connection URI |
| `JWT_ACCESS_SECRET`, `QR_SIGNING_SECRET`, `OTP_SECRET` | Separate, strong randomly generated secrets |
| `PORT`, `NODE_ENV`, `CLIENT_URL`, `CORS_ALLOWED_ORIGINS` | Server and frontend configuration |
| `ALLOWED_EMAIL_DOMAINS`, `CAMPUS_NAME`, `TICKET_PREFIX` | Institutional registration and ticket settings |
| `EMAIL_MODE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Email configuration |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Media storage configuration |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_DEPARTMENT` | Initial administrator configuration |

For institutional registration, configure only authorized college email domains. For Gmail SMTP, use an app password and enable `EMAIL_MODE=smtp`.

Set `VITE_API_BASE_URL` and `VITE_CAMPUS_NAME` in the client environment file as required by the template. Never put server credentials in client environment variables or commit actual `.env` files.

### 3. Start the application

For a new database, configure and create the initial administrator using:

```bash
npm run seed:admin
```

Do not run seed commands against an existing institutional database without reviewing their effects first.

Open two terminals at the project root:

```bash
# Terminal 1 â€” backend
npm run server
```

```bash
# Terminal 2 â€” frontend
npm run client
```

The default frontend URL is `http://localhost:5173` and the backend runs on port `5000`.

## Testing

Run from the repository root:

```bash
npm --prefix server run test:unit
npm --prefix server run test:integration
npm --prefix client run lint
npm --prefix client run build
```

Integration tests must use the isolated `eventnext_integration_test` database, never the live application database.

Latest reported local verification (16 December 2026): 21 unit tests and 13 integration tests passed. The frontend production build passed; ESLint reported zero errors and 10 warnings. Core workflows were also checked manually, including registration, QR image check-in, duplicate prevention, CSV export, announcements and amendment history.

Optional service connectivity checks:

```bash
npm --prefix server run verify:smtp
npm --prefix server run verify:cloudinary
```

## Project structure

```text
EventNest/
â”œâ”€â”€ .github/          # GitHub Actions workflows
â”œâ”€â”€ client/           # React frontend
â”œâ”€â”€ server/           # Express API, models, services and tests
â”œâ”€â”€ docs/             # Technical documentation
â”œâ”€â”€ .gitignore
â”œâ”€â”€ package.json
â”œâ”€â”€ package-lock.json
â””â”€â”€ README.md
```

## Deployment

The planned deployment uses Vercel for the frontend, Render for the backend and MongoDB Atlas for the database. Configure production environment variables, the actual backend URL, frontend API routing and allowed origins before going live. The application has not yet been verified on these production services.

See the [Deployment Guide](docs/DEPLOYMENT_GUIDE.md) for configuration details.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Design](docs/DATABASE.md)
- [Permission Matrix](docs/PERMISSION_MATRIX.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)

## Current limitations and future improvements

- Complete mobile and tablet usability verification across all workspaces.
- Physical mobile camera scanning and production HTTPS verification remain pending. Camera access requires a secure browser context and permission.
- QR signatures help prevent forgery and ticket reuse, but organizers should still verify the attendee's college ID because a valid pass screenshot can be shared before check-in.
- Bulk academic profile updates and annual student promotion are planned enhancements.

## Author

**Pranay Maheshwari**
Master of Computer Applications (MCA) â€” KIET Group of Institutions
