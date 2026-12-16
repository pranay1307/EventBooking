# EventNest — Final Acceptance Testing Stabilization Plan

**Branch:** `eventnest-final-corrections` (Preserving `main`, `backup-before-qa-corrections`, `backup-before-final-upgrade`, `backup-before-final-fat-fixes`)  
**Main DB (Preserved):** `eventnext` · **Isolated Test DB:** `eventnext_integration_test`

| Stage | Scope | Primary Files | Checkpoint |
| :--- | :--- | :--- | :--- |
| **Stage 1** | Academic eligibility (`QA-003`) | `EligibilityCriteriaEditor.jsx`, `CreateEventPage.jsx`, `EditEventPage.jsx`, `eventController.js`, `registrationController.js` | `1921025` |
| **Stage 2** | Approved event amendment UI (`QA-033`) | `ManageEventsPage.jsx` | `c34bd8e` |
| **Stage 3** | Organization type persistence (`QA-042`) & draft tests | `clubController.js`, `08_qa_final_corrections.test.js` | `b0341aa` |
| **Stage 4** | Temp permission labels (`QA-001`) & proposal inspection (`QA-027`) | `ClubHeadDashboard.jsx`, `ProposalReviewPage.jsx` | `82d367e` |
| **Stage 5** | Compact navbar, synced unread badges, `Toast` system, `EventCard` (`QA-008`, `QA-013`, `QA-025`) | `AuthContext.jsx`, `Navbar.jsx`, `DashboardLayout.jsx`, `Toast.jsx`, `EventCard.jsx`, `NotificationsPage.jsx`, `StudentDashboard.jsx`, `ManageEventsPage.jsx`, `App.jsx` | `dde9384` |
| **Stage 6** | Branding & Mongoose `returnDocument: 'after'` (`QA-006`, `QA-007`, `QA-041`) | 7 server controllers/services | `cbb30ec` |
| **Stage 7** | Full automated regression (`21/21` unit, `12/12` integration, lint, build, audit) | `server/tests/**` | Verified |
| **Stage 8** | Final tracker & report synchronization | `QA_TRACKER.md`, `IMPLEMENTATION_PROGRESS.md`, `REGRESSION_TEST_REPORT.md`, `IMPLEMENTATION_PLAN.md` | Final commit |
