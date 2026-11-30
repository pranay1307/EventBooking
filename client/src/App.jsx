import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ConfigProvider } from './context/ConfigContext.jsx';
import { Navbar } from './components/layout/Navbar.jsx';
import { Footer } from './components/layout/Footer.jsx';
import { DashboardLayout } from './components/layout/DashboardLayout.jsx';
import { ProtectedRoute } from './components/common/ProtectedRoute.jsx';
import { GuestRoute } from './components/common/GuestRoute.jsx';

// Public Pages
import { HomePage } from './pages/public/HomePage.jsx';
import { EventDirectoryPage } from './pages/public/EventDirectoryPage.jsx';
import { EventDetailPage } from './pages/public/EventDetailPage.jsx';
import { LoginPage } from './pages/public/LoginPage.jsx';
import { RegisterPage } from './pages/public/RegisterPage.jsx';
import { VerifyEmailPage } from './pages/public/VerifyEmailPage.jsx';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from './pages/public/ResetPasswordPage.jsx';
import { AboutPage } from './pages/public/AboutPage.jsx';
import { ContactPage } from './pages/public/ContactPage.jsx';
import { NotFoundPage } from './pages/public/NotFoundPage.jsx';
import { NotificationsPage } from './pages/student/NotificationsPage.jsx';

// Student Pages
import { StudentDashboard } from './pages/student/StudentDashboard.jsx';
import { MyTicketsPage } from './pages/student/MyTicketsPage.jsx';
import { MyRegistrationsPage } from './pages/student/MyRegistrationsPage.jsx';
import { StudentProfilePage } from './pages/student/StudentProfilePage.jsx';

// Organizer Pages
import { OrganizerDashboard } from './pages/organizer/OrganizerDashboard.jsx';
import { CreateEventPage } from './pages/organizer/CreateEventPage.jsx';
import { EditEventPage } from './pages/organizer/EditEventPage.jsx';
import { ManageEventsPage } from './pages/organizer/ManageEventsPage.jsx';
import { ClubHeadDashboard } from './pages/organizer/ClubHeadDashboard.jsx';
import { EventRosterPage } from './pages/organizer/EventRosterPage.jsx';
import { GateScannerPage } from './pages/organizer/GateScannerPage.jsx';

// Admin Pages
import { AdminDashboard } from './pages/admin/AdminDashboard.jsx';
import { ProposalReviewPage } from './pages/admin/ProposalReviewPage.jsx';
import { UserManagementPage } from './pages/admin/UserManagementPage.jsx';
import { ClubManagementPage } from './pages/admin/ClubManagementPage.jsx';
import { VenueManagementPage } from './pages/admin/VenueManagementPage.jsx';
import { InstitutionalAnalyticsPage } from './pages/admin/InstitutionalAnalyticsPage.jsx';
import { AuditLogsPage } from './pages/admin/AuditLogsPage.jsx';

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
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ConfigProvider>
        <AuthProvider>
          <Routes>
            {/* Public Website Routes */}
            <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
            <Route path="/events" element={<PublicLayout><EventDirectoryPage /></PublicLayout>} />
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

            {/* Student Dashboard Routes */}
            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRoles={['Student', 'Organizer', 'Admin']}>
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

            {/* Organizer Dashboard Routes */}
            <Route
              path="/organizer"
              element={
                <ProtectedRoute allowedRoles={['Organizer', 'Admin']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/organizer/dashboard" replace />} />
              <Route path="dashboard" element={<OrganizerDashboard />} />
              <Route path="clubs" element={<ClubHeadDashboard />} />
              <Route path="events" element={<ManageEventsPage />} />
              <Route path="events/new" element={<CreateEventPage />} />
              <Route path="events/:id/edit" element={<EditEventPage />} />
              <Route path="events/:id/roster" element={<EventRosterPage />} />
              <Route path="events/:id/scanner" element={<GateScannerPage />} />
            </Route>

            {/* Admin Dashboard Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['Admin']}>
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
        </AuthProvider>
      </ConfigProvider>
    </BrowserRouter>
  );
}

export default App;
