import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, User, LogOut, Shield, PlusCircle, CheckCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export const Navbar = () => {
  const { user, isAuthenticated, isOrganizer, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center text-white shadow-md shadow-brand-500/20">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xl font-black tracking-tight text-slate-900">
              Event<span className="text-brand-600">Nest</span>
            </span>
            <span className="hidden sm:inline-block ml-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 rounded-full border border-brand-200">
              KIET Campus
            </span>
          </div>
        </Link>

        <nav className="flex items-center space-x-3 sm:space-x-4">
          <Link
            to="/events"
            className="text-sm font-medium text-slate-600 hover:text-brand-600 transition-colors px-3 py-2 rounded-lg hover:bg-slate-50"
          >
            Explore Events
          </Link>

          {isAuthenticated ? (
            <div className="flex items-center space-x-3">
              {isOrganizer && (
                <Link
                  to="/organizer/dashboard"
                  className="hidden sm:inline-flex items-center space-x-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  <PlusCircle className="w-4 h-4 text-brand-600" />
                  <span>Organizer Hub</span>
                </Link>
              )}

              {isAdmin && (
                <Link
                  to="/admin/dashboard"
                  className="hidden sm:inline-flex items-center space-x-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 transition-colors"
                >
                  <Shield className="w-4 h-4 text-amber-600" />
                  <span>Admin Console</span>
                </Link>
              )}

              <div className="flex items-center space-x-2 pl-2 border-l border-slate-200">
                <span className="text-xs font-medium text-slate-700 hidden md:inline-block">
                  {user?.fullName?.split(' ')[0]} ({user?.role})
                </span>
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <Link
                to="/login"
                className="text-sm font-medium text-slate-700 hover:text-brand-600 px-3 py-2 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Log In
              </Link>
              <Link
                to="/register"
                className="text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 px-4 py-2 rounded-lg shadow-sm shadow-brand-600/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                Sign Up
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
};
