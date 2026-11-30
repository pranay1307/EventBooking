import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { Navbar } from './components/layout/Navbar.jsx';
import { Footer } from './components/layout/Footer.jsx';
import { DashboardLayout } from './components/layout/DashboardLayout.jsx';
import { ProtectedRoute } from './components/common/ProtectedRoute.jsx';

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

// Student Pages
import { StudentDashboard } from './pages/student/StudentDashboard.jsx';
import { MyTicketsPage } from './pages/student/MyTicketsPage.jsx';
import { MyRegistrationsPage } from './pages/student/MyRegistrationsPage.jsx';
import { StudentProfilePage } from './pages/student/StudentProfilePage.jsx';

// Organizer Pages
import { OrganizerDashboard } from './pages/organizer/OrganizerDashboard.jsx';
import { CreateEventPage } from './pages/organizer/CreateEventPage.jsx';
import { ManageEventsPage } from './pages/organizer/ManageEventsPage.jsx';
import { EventRosterPage } from './pages/organizer/EventRosterPage.jsx';
import { GateScannerPage } from './pages/organizer/GateScannerPage.jsx';

// Admin Pages
import { AdminDashboard } from './pages/admin/AdminDashboard.jsx';
import { ProposalReviewPage } from './pages/admin/ProposalReviewPage.jsx';
import { UserManagementPage } from './pages/admin/UserManagementPage.jsx';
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
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Website Routes (Header + Footer) */}
          <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
          <Route path="/events" element={<PublicLayout><EventDirectoryPage /></PublicLayout>} />
          <Route path="/events/:id" element={<PublicLayout><EventDetailPage /></PublicLayout>} />
          <Route path="/login" element={<PublicLayout><LoginPage /></PublicLayout>} />
          <Route path="/register" element={<PublicLayout><RegisterPage /></PublicLayout>} />
          <Route path="/verify-email" element={<PublicLayout><VerifyEmailPage /></PublicLayout>} />
          <Route path="/forgot-password" element={<PublicLayout><ForgotPasswordPage /></PublicLayout>} />
          <Route path="/reset-password" element={<PublicLayout><ResetPasswordPage /></PublicLayout>} />
          <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
          <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />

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
            <Route path="events" element={<ManageEventsPage />} />
            <Route path="events/new" element={<CreateEventPage />} />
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
            <Route path="users" element={<UserManagementPage />} />
            <Route path="venues" element={<VenueManagementPage />} />
            <Route path="analytics" element={<InstitutionalAnalyticsPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
          </Route>

          {/* Catch-All Redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
