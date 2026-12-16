import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ConfigProvider } from './context/ConfigContext.jsx';
import { Navbar } from './components/layout/Navbar.jsx';
import { Footer } from './components/layout/Footer.jsx';
import { DashboardLayout } from './components/layout/DashboardLayout.jsx';
import { ProtectedRoute } from './components/common/ProtectedRoute.jsx';
import { GuestRoute } from './components/common/GuestRoute.jsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx';
import { ToastProvider } from './components/common/Toast.jsx';

// Core Public Pages (eagerly loaded for instant initial render)
import { HomePage } from './pages/public/HomePage.jsx';
import { EventDirectoryPage } from './pages/public/EventDirectoryPage.jsx';
import { EventDetailPage } from './pages/public/EventDetailPage.jsx';
import { LoginPage } from './pages/public/LoginPage.jsx';
import { RegisterPage } from './pages/public/RegisterPage.jsx';
import { NotFoundPage } from './pages/public/NotFoundPage.jsx';

const lazyPage = (importer, exportName) =>
  lazy(() => importer().then((m) => ({ default: m[exportName] })));

// Secondary Public Pages
const VerifyEmailPage = lazyPage(() => import('./pages/public/VerifyEmailPage.jsx'), 'VerifyEmailPage');
const ForgotPasswordPage = lazyPage(() => import('./pages/public/ForgotPasswordPage.jsx'), 'ForgotPasswordPage');
const ResetPasswordPage = lazyPage(() => import('./pages/public/ResetPasswordPage.jsx'), 'ResetPasswordPage');
const AboutPage = lazyPage(() => import('./pages/public/AboutPage.jsx'), 'AboutPage');
const ClubsDirectoryPage = lazyPage(() => import('./pages/public/ClubsDirectoryPage.jsx'), 'ClubsDirectoryPage');
const ContactPage = lazyPage(() => import('./pages/public/ContactPage.jsx'), 'ContactPage');
const NotificationsPage = lazyPage(() => import('./pages/student/NotificationsPage.jsx'), 'NotificationsPage');

// Student Pages
const StudentDashboard = lazyPage(() => import('./pages/student/StudentDashboard.jsx'), 'StudentDashboard');
const MyTicketsPage = lazyPage(() => import('./pages/student/MyTicketsPage.jsx'), 'MyTicketsPage');
const MyRegistrationsPage = lazyPage(() => import('./pages/student/MyRegistrationsPage.jsx'), 'MyRegistrationsPage');
const StudentProfilePage = lazyPage(() => import('./pages/student/StudentProfilePage.jsx'), 'StudentProfilePage');

// Organizer & Club Head Pages
const OrganizerDashboard = lazyPage(() => import('./pages/organizer/OrganizerDashboard.jsx'), 'OrganizerDashboard');
const CreateEventPage = lazyPage(() => import('./pages/organizer/CreateEventPage.jsx'), 'CreateEventPage');
const EditEventPage = lazyPage(() => import('./pages/organizer/EditEventPage.jsx'), 'EditEventPage');
const ManageEventsPage = lazyPage(() => import('./pages/organizer/ManageEventsPage.jsx'), 'ManageEventsPage');
const ClubHeadDashboard = lazyPage(() => import('./pages/organizer/ClubHeadDashboard.jsx'), 'ClubHeadDashboard');
const EventRosterPage = lazyPage(() => import('./pages/organizer/EventRosterPage.jsx'), 'EventRosterPage');
const GateScannerPage = lazyPage(() => import('./pages/organizer/GateScannerPage.jsx'), 'GateScannerPage');
const ScannerHubPage = lazyPage(() => import('./pages/organizer/ScannerHubPage.jsx'), 'ScannerHubPage');

// Admin Pages
const AdminDashboard = lazyPage(() => import('./pages/admin/AdminDashboard.jsx'), 'AdminDashboard');
const ProposalReviewPage = lazyPage(() => import('./pages/admin/ProposalReviewPage.jsx'), 'ProposalReviewPage');
const UserManagementPage = lazyPage(() => import('./pages/admin/UserManagementPage.jsx'), 'UserManagementPage');
const ClubManagementPage = lazyPage(() => import('./pages/admin/ClubManagementPage.jsx'), 'ClubManagementPage');
const VenueManagementPage = lazyPage(() => import('./pages/admin/VenueManagementPage.jsx'), 'VenueManagementPage');
const InstitutionalAnalyticsPage = lazyPage(() => import('./pages/admin/InstitutionalAnalyticsPage.jsx'), 'InstitutionalAnalyticsPage');
const AuditLogsPage = lazyPage(() => import('./pages/admin/AuditLogsPage.jsx'), 'AuditLogsPage');

function RouteFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center p-8">
      <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
        <div className="w-5 h-5 border-2 border-academic-navy border-t-transparent rounded-full animate-spin" />
        <span>Loading workspace...</span>
      </div>
    </div>
  );
}

function PublicLayout({ children }) {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <Navbar />
      <main className="flex-grow">{children}</main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ConfigProvider>
        <AuthProvider>
          <ToastProvider>
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public Website Routes */}
            <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
            <Route path="/events" element={<PublicLayout><EventDirectoryPage /></PublicLayout>} />
            <Route path="/clubs" element={<PublicLayout><ClubsDirectoryPage /></PublicLayout>} />
            <Route path="/events/:id" element={<PublicLayout><EventDetailPage /></PublicLayout>} />
            <Route path="/login" element={<GuestRoute><PublicLayout><LoginPage /></PublicLayout></GuestRoute>} />
            <Route path="/register" element={<GuestRoute><PublicLayout><RegisterPage /></PublicLayout></GuestRoute>} />
            <Route path="/verify-email" element={<PublicLayout><VerifyEmailPage /></PublicLayout>} />
            <Route path="/forgot-password" element={<GuestRoute><PublicLayout><ForgotPasswordPage /></PublicLayout></GuestRoute>} />
            <Route path="/reset-password" element={<GuestRoute><PublicLayout><ResetPasswordPage /></PublicLayout></GuestRoute>} />
            <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
            <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute allowedRoles={['Student', 'Organizer', 'Admin', 'ClubHead']}>
                  <PublicLayout>
                    <NotificationsPage />
                  </PublicLayout>
                </ProtectedRoute>
              }
            />

            {/* Student Dashboard Routes (All roles retain Student portal capability) */}
            <Route
              path="/student"
              element={
                <ProtectedRoute requiredCapability="student">
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/student/dashboard" replace />} />
              <Route path="dashboard" element={<StudentDashboard />} />
              <Route path="tickets" element={<MyTicketsPage />} />
              <Route path="registrations" element={<MyRegistrationsPage />} />
              <Route path="profile" element={<StudentProfilePage />} />
            </Route>

            {/* Canonical Club Head Dashboard Route (EN-F005, GC-006) */}
            <Route
              path="/club-head"
              element={
                <ProtectedRoute requiredCapability="clubHead">
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/club-head/dashboard" replace />} />
              <Route path="dashboard" element={<ClubHeadDashboard />} />
            </Route>

            {/* Organizer & Attendance Scanner Routes */}
            <Route
              path="/organizer"
              element={
                <ProtectedRoute requiredCapability="scanner">
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/organizer/dashboard" replace />} />
              <Route
                path="dashboard"
                element={
                  <ProtectedRoute requiredCapability="organizer">
                    <OrganizerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="clubs"
                element={
                  <ProtectedRoute requiredCapability="clubHead">
                    <ClubHeadDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events"
                element={
                  <ProtectedRoute requiredCapability="organizer">
                    <ManageEventsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events/new"
                element={
                  <ProtectedRoute requiredCapability="organizer">
                    <CreateEventPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events/:id/edit"
                element={
                  <ProtectedRoute requiredCapability="organizer">
                    <EditEventPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="events/:id/roster"
                element={
                  <ProtectedRoute requiredCapability="organizer">
                    <EventRosterPage />
                  </ProtectedRoute>
                }
              />
              <Route path="scanner" element={<ScannerHubPage />} />
              <Route path="events/:id/scanner" element={<GateScannerPage />} />
            </Route>

            {/* Admin Dashboard Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute requiredCapability="admin">
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="proposals" element={<ProposalReviewPage />} />
              <Route path="clubs" element={<ClubManagementPage />} />
              <Route path="users" element={<UserManagementPage />} />
              <Route path="venues" element={<VenueManagementPage />} />
              <Route path="analytics" element={<InstitutionalAnalyticsPage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
            </Route>

            {/* 404 Not Found Page */}
            <Route path="*" element={<PublicLayout><NotFoundPage /></PublicLayout>} />
          </Routes>
          </Suspense>
          </ToastProvider>
        </AuthProvider>
      </ConfigProvider>
    </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
