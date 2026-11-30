import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';

export const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (user && location.pathname.includes('/dashboard')) {
      localStorage.setItem('eventnest_last_dashboard', location.pathname);
    }
  }, [user, location.pathname]);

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

  // Institutional Admins have global access to all dashboards
  const isAuthorized =
    !allowedRoles ||
    user.role === 'Admin' ||
    allowedRoles.includes(user.role) ||
    (allowedRoles.includes('Organizer') && user.role === 'ClubHead');

  if (!isAuthorized) {
    // Redirect user to their own authorized dashboard (EN-001C)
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
