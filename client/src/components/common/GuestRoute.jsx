import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  useAuth,
  isPathAuthorizedForUser,
  getPreferredDashboardForUser
} from '../../context/AuthContext.jsx';

/**
 * GuestRoute (EN-001B, EN-001C):
 * Wraps unauthenticated auth pages (/login, /register, /forgot-password, /reset-password).
 * Prevents login form flash during session initialization and restores authorized destination / last dashboard.
 */
export const GuestRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-9 h-9 border-4 border-academic-navy border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-slate-500">Checking session...</p>
      </div>
    );
  }

  if (user) {
    const fromPath = location.state?.from?.pathname;
    if (
      fromPath &&
      !['/login', '/register', '/forgot-password', '/reset-password'].includes(fromPath) &&
      isPathAuthorizedForUser(user, fromPath)
    ) {
      return <Navigate to={fromPath} replace />;
    }

    return <Navigate to={getPreferredDashboardForUser(user)} replace />;
  }

  return children;
};
