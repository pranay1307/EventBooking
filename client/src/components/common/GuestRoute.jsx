import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';

/**
 * GuestRoute (EN-001B):
 * Wraps unauthenticated auth pages (/login, /register, /forgot-password, /reset-password).
 * If a session is currently being restored, renders a clean loading state to prevent form flashes.
 * If the user is already authenticated, smoothly redirects them to their intended destination or dashboard.
 */
export const GuestRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-9 h-9 border-3 border-academic-navy border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-slate-500">Checking session...</p>
      </div>
    );
  }

  if (user) {
    const fromPath = location.state?.from?.pathname;
    if (fromPath && !['/login', '/register'].includes(fromPath)) {
      return <Navigate to={fromPath} replace />;
    }

    if (user.role === 'Admin') {
      return <Navigate to="/admin/dashboard" replace />;
    } else if (user.role === 'Organizer' || user.role === 'ClubHead') {
      return <Navigate to="/organizer/dashboard" replace />;
    } else {
      return <Navigate to="/student/dashboard" replace />;
    }
  }

  return children;
};
