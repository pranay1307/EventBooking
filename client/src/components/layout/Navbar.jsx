import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, LogOut, Shield, PlusCircle, Ticket, Menu, X, Bell, QrCode } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

export const Navbar = () => {
  const { user, isAuthenticated, isOrganizer, isClubHead, isScannerAuthorized, isAdmin, logout } = useAuth();
  const { campusConfig } = useCampusConfig();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      {/* Institutional Top Bar */}
      <div className="bg-academic-navy text-slate-300 text-[11px] py-1 px-4 text-center sm:text-left sm:px-8 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <span>
            {campusConfig.campusName} — {campusConfig.campusTagline}
          </span>
          {campusConfig.locationLabel && (
            <span className="hidden md:inline-block text-slate-400">{campusConfig.locationLabel}</span>
          )}
        </div>
      </div>

      {/* Main Navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center space-x-2.5">
          {campusConfig.branding?.collegeLogoUrl ? (
            <img
              src={campusConfig.branding.collegeLogoUrl}
              alt={campusConfig.campusName}
              className="w-9 h-9 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-academic-navy flex items-center justify-center text-white shadow-sm">
              <Calendar className="w-5 h-5 text-white" />
            </div>
          )}
          <div>
            <span className="text-xl font-bold tracking-tight text-academic-navy">
              Event<span className="text-academic-indigo">Nest</span>
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-2">
          <Link
            to="/events"
            className="text-xs font-semibold text-slate-700 hover:text-academic-blue hover:bg-slate-50 px-3 py-2 rounded-md transition-colors"
          >
            Explore Events
          </Link>
          <Link
            to="/clubs"
            className="text-xs font-semibold text-slate-700 hover:text-academic-blue hover:bg-slate-50 px-3 py-2 rounded-md transition-colors"
          >
            Clubs
          </Link>
          <Link
            to="/about"
            className="text-xs font-semibold text-slate-700 hover:text-academic-blue hover:bg-slate-50 px-3 py-2 rounded-md transition-colors"
          >
            About
          </Link>
          <Link
            to="/contact"
            className="text-xs font-semibold text-slate-700 hover:text-academic-blue hover:bg-slate-50 px-3 py-2 rounded-md transition-colors"
          >
            Contact
          </Link>

          {isAuthenticated ? (
            <div className="flex items-center space-x-2 pl-3 border-l border-slate-200">
              {/* Notifications Link */}
              <Link
                to="/notifications"
                className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 hover:text-academic-navy transition-colors relative"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
              </Link>

              {/* Student Pass Link */}
              <Link
                to="/student/tickets"
                className="inline-flex items-center space-x-1 text-xs font-medium px-2.5 py-1.5 rounded-md text-slate-700 hover:bg-slate-100 transition-colors"
                title="My Passes"
              >
                <Ticket className="w-4 h-4 text-academic-blue" />
                <span>My Tickets</span>
              </Link>

              {/* Student Dashboard */}
              <Link
                to="/student/dashboard"
                className="inline-flex items-center space-x-1 text-xs font-medium px-2.5 py-1.5 rounded-md text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <span>Dashboard</span>
              </Link>

              {/* Organizer Hub */}
              {isOrganizer && (
                <Link
                  to="/organizer/dashboard"
                  className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-blue-50 text-academic-blue hover:bg-blue-100 border border-blue-200 transition-colors"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Organizer</span>
                </Link>
              )}

              {/* Club Head Hub */}
              {isClubHead && !isAdmin && (
                <Link
                  to="/club-head/dashboard"
                  className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-indigo-50 text-academic-indigo hover:bg-indigo-100 border border-indigo-200 transition-colors"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Club Head</span>
                </Link>
              )}

              {/* Volunteer Scanner */}
              {isScannerAuthorized && !isOrganizer && (
                <Link
                  to="/organizer/scanner"
                  className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scanner</span>
                </Link>
              )}

              {/* Admin Console */}
              {isAdmin && (
                <Link
                  to="/admin/dashboard"
                  className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200 transition-colors"
                >
                  <Shield className="w-3.5 h-3.5 text-amber-700" />
                  <span>Admin</span>
                </Link>
              )}

              {/* User Dropdown / Sign out */}
              <div className="flex items-center space-x-2 pl-2">
                <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded">
                  {user?.fullName?.split(' ')[0]} ({user?.role})
                </span>
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="p-1.5 text-slate-500 hover:text-academic-error hover:bg-red-50 rounded-md transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center space-x-2 pl-3 border-l border-slate-200">
              <Link
                to="/login"
                className="text-xs font-semibold text-slate-700 hover:text-academic-blue px-3 py-1.5 rounded-md hover:bg-slate-50 transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="text-xs font-semibold text-white bg-academic-navy hover:bg-slate-800 px-3.5 py-1.5 rounded-md shadow-sm transition-colors"
              >
                Register
              </Link>
            </div>
          )}
        </nav>

        {/* Mobile menu button */}
        <div className="md:hidden flex items-center">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-2 pb-4 space-y-2">
          <Link
            to="/events"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
          >
            Explore Events
          </Link>
          <Link
            to="/clubs"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
          >
            Clubs &amp; Societies
          </Link>
          <Link
            to="/about"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
          >
            About
          </Link>
          <Link
            to="/contact"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
          >
            Contact
          </Link>

          {isAuthenticated ? (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <Link
                to="/student/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
              >
                Student Dashboard
              </Link>
              <Link
                to="/student/tickets"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
              >
                My Tickets & Passes
              </Link>
              {isOrganizer && (
                <Link
                  to="/organizer/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 text-sm font-medium text-academic-blue hover:bg-blue-50 rounded-md"
                >
                  Organizer Hub
                </Link>
              )}
              {isClubHead && !isAdmin && (
                <Link
                  to="/club-head/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 text-sm font-medium text-academic-indigo hover:bg-indigo-50 rounded-md"
                >
                  Club Head Hub
                </Link>
              )}
              {isScannerAuthorized && !isOrganizer && (
                <Link
                  to="/organizer/scanner"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 rounded-md"
                >
                  Gate Scanner
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 rounded-md"
                >
                  Admin Console
                </Link>
              )}
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="w-full text-left px-3 py-2 text-sm font-medium text-academic-error hover:bg-red-50 rounded-md"
              >
                Sign Out ({user?.fullName})
              </button>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-100 flex flex-col space-y-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2 text-sm font-medium text-white bg-academic-navy rounded-md"
              >
                Register as Student
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
