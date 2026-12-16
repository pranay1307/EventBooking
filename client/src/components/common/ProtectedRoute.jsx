import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  useAuth,
  LAST_DASHBOARD_KEY,
  deriveCapabilityFlags,
  getDefaultDashboardForUser
} from '../../context/AuthContext.jsx';

const TOP_LEVEL_DASHBOARDS = [
  '/student/dashboard',
  '/organizer/dashboard',
  '/club-head/dashboard',
  '/organizer/clubs',
  '/admin/dashboard'
];

export const ProtectedRoute = ({ children, allowedRoles, requiredCapability }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  const flags = deriveCapabilityFlags(user);

  let isAuthorized = false;
  if (user) {
    if (requiredCapability === 'admin') {
      isAuthorized = flags.isAdmin;
    } else if (requiredCapability === 'clubHead') {
      isAuthorized = flags.isClubHead;
    } else if (requiredCapability === 'organizer') {
      isAuthorized = flags.isOrganizer;
    } else if (requiredCapability === 'scanner') {
      isAuthorized = flags.isScannerAuthorized;
    } else if (requiredCapability === 'student') {
      isAuthorized = true;
    } else if (allowedRoles) {
      isAuthorized =
        flags.isAdmin ||
        allowedRoles.includes(user.role) ||
        (allowedRoles.includes('Organizer') && flags.isOrganizer) ||
        (allowedRoles.includes('ClubHead') && flags.isClubHead);
    } else {
      isAuthorized = true;
    }
  }

  useEffect(() => {
    if (user && isAuthorized && TOP_LEVEL_DASHBOARDS.includes(location.pathname)) {
      localStorage.setItem(LAST_DASHBOARD_KEY, location.pathname);
    }
  }, [user, isAuthorized, location.pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-academic-navy border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-medium text-slate-600">Verifying academic credentials...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isAuthorized) {
    return <Navigate to={getDefaultDashboardForUser(user)} replace />;
  }

  return children;
};
