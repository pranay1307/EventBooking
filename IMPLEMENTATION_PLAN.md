# EventNest — Master Implementation Plan (`QA-001` – `QA-040`)

**Baseline Commit:** `53a9d04`  
**Branch:** `eventnest-final-corrections`  
**Main Database (Preserved):** `eventnext`  
**Isolated Test Database:** `eventnext_integration_test`  

---

## Stage-by-Stage Mapping (`QA-001` – `QA-040`)

| Stage | Scope & QA IDs | Primary Files | Checkpoint |
| :--- | :--- | :--- | :--- |
| **Stage 1** | Security & Dependency Hardening (`QA-001`, `QA-002`, `QA-004`, `QA-009`, `QA-013`, `QA-036`, `QA-037`, `QA-038`) | `package.json`, `server/package.json`, `client/package.json`, `client/vite.config.js`, `server/src/models/User.js`, `server/src/services/authorizationService.js`, `server/src/controllers/invitationController.js`, `server/src/controllers/clubController.js`, `server/src/middlewares/errorMiddleware.js`, `DEPLOYMENT_GUIDE.md` | Committed (`56ccb82`) |
| **Stage 2** | Campus Config & Org Management (`QA-003`, `QA-006`, `QA-007`, `QA-015`, `QA-016`, `QA-017`, `QA-018`, `QA-019`, `QA-020`, `QA-021`, `QA-023`, `QA-024`, `QA-026`) | `server/src/models/CampusConfig.js`, `User.js`, `Event.js`, `EmailDeliveryLog.js`, `configController.js`, `authController.js`, `userController.js`, `clubController.js`, `adminController.js`, `registrationController.js`, `emailService.js`, `CampusSettingsModal.jsx`, `ClubManagementPage.jsx`, `UserManagementPage.jsx`, `OrganizerDashboard.jsx`, `ClubHeadDashboard.jsx`, `StudentDashboard.jsx`, `StudentProfilePage.jsx` | Committed (`76058fb`) |
| **Stage 3** | Event Lifecycle, Review & Amendments (`QA-022`, `QA-027`, `QA-028`, `QA-033`) | `server/src/models/Event.js`, `eventController.js`, `adminController.js`, `eventRoutes.js`, `adminRoutes.js`, `ManageEventsPage.jsx`, `OrganizerDashboard.jsx`, `ProposalReviewPage.jsx` | Committed (`22cbf14`) |
| **Stage 4** | Registration, QR & Attendance (`QA-014`, `QA-029`, `QA-030`, `QA-031`, `QA-032`, `QA-034`) | `server/src/controllers/registrationController.js`, `client/src/pages/student/MyTicketsPage.jsx`, `client/src/pages/organizer/GateScannerPage.jsx`, `client/src/pages/organizer/ScannerHubPage.jsx` | Committed (`4b0d7d0`) |
| **Stage 5** | Notifications, Feedback & Analytics (`QA-012`, Announcement Emails, Feedback Privacy) | `server/src/services/emailService.js`, `server/src/controllers/eventController.js`, `client/src/pages/organizer/ManageEventsPage.jsx` | Committed (`7f7b338`) |
| **Stage 6** | Responsive Dashboard UI Modernization (`QA-008`, `QA-025`) | `client/src/components/layout/DashboardLayout.jsx`, `client/src/components/common/Modal.jsx`, `client/src/pages/organizer/ClubHeadDashboard.jsx` | Committed (`db39143`) |
| **Stage 7** | Performance & Bundle Optimization (`QA-010`, `QA-035`) | `client/src/App.jsx`, `client/src/pages/organizer/GateScannerPage.jsx` | Committed (`b78eb8b`) |
| **Stage 8** | Deployment, CI & Regression Tests (`QA-005`, `QA-039`, `QA-040`) | `.github/workflows/ci.yml`, `server/src/middlewares/authMiddleware.js`, `server/src/controllers/adminController.js`, `server/src/models/AuditLog.js`, `server/tests/integration/07_recovery_notifications_feedback_config.test.js`, `server/tests/integration/08_qa_final_corrections.test.js` | Committed (`8840f84`) |
| **Stage 9** | Final Verification & Reporting | `IMPLEMENTATION_PLAN.md`, `QA_TRACKER.md`, `IMPLEMENTATION_PROGRESS.md`, `REGRESSION_TEST_REPORT.md`, `README.md` | Committed in Stage 9 |
