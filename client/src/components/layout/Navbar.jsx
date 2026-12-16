import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, LogOut, Shield, PlusCircle, Ticket, Menu, X, Bell, QrCode, ChevronDown, User, LayoutDashboard } from 'lucide-react';
import { useAuth, getDefaultDashboardForUser } from '../../context/AuthContext.jsx';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

export const Navbar = () => {
  const { user, isAuthenticated, isOrganizer, isClubHead, isScannerAuthorized, isAdmin, unreadCount, logout } = useAuth();
  const { campusConfig } = useCampusConfig();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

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
              {/* Notification Bell with Unread Badge */}
              <Link
                to="/notifications"
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 hover:text-academic-navy transition-colors relative"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-red-600 text-white text-[9px] font-bold leading-none">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>

              {/* Primary Dashboard Shortcut */}
              <Link
                to={getDefaultDashboardForUser(user)}
                className="inline-flex items-center space-x-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 text-academic-navy hover:bg-slate-200 transition-colors"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-academic-blue" />
                <span>Dashboard</span>
              </Link>

              {/* Compact Profile & Workspace Dropdown */}
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
                >
                  <span className="w-5 h-5 rounded-full bg-academic-navy text-white flex items-center justify-center text-[10px] font-bold">
                    {user?.fullName?.charAt(0)?.toUpperCase() || 'U'}
                  </span>
                  <span className="max-w-[90px] truncate">{user?.fullName?.split(' ')[0]}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-50 text-xs"
                  >
                    <div className="px-3.5 py-2 border-b border-slate-100">
                      <div className="font-bold text-slate-900 truncate">{user?.fullName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                    </div>

                    <div className="py-1 border-b border-slate-100">
                      <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Workspaces
                      </div>
                      <Link
                        to="/student/dashboard"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2 px-3.5 py-1.5 text-slate-700 hover:bg-slate-50 font-medium"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5 text-slate-400" />
                        <span>Student Portal</span>
                      </Link>
                      {isOrganizer && (
                        <Link
                          to="/organizer/dashboard"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-1.5 text-academic-blue hover:bg-blue-50 font-semibold"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          <span>Organizer Studio</span>
                        </Link>
                      )}
                      {isClubHead && !isAdmin && (
                        <Link
                          to="/club-head/dashboard"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-1.5 text-academic-indigo hover:bg-indigo-50 font-semibold"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>Club Head Hub</span>
                        </Link>
                      )}
                      {isScannerAuthorized && !isOrganizer && (
                        <Link
                          to="/organizer/scanner"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-1.5 text-emerald-700 hover:bg-emerald-50 font-semibold"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Gate Scanner</span>
                        </Link>
                      )}
                      {isAdmin && (
                        <Link
                          to="/admin/dashboard"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-1.5 text-amber-800 hover:bg-amber-50 font-semibold"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>Admin Console</span>
                        </Link>
                      )}
                    </div>

                    <div className="py-1 border-b border-slate-100">
                      <Link
                        to="/student/tickets"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2 px-3.5 py-1.5 text-slate-700 hover:bg-slate-50"
                      >
                        <Ticket className="w-3.5 h-3.5 text-slate-400" />
                        <span>My Tickets &amp; Passes</span>
                      </Link>
                      <Link
                        to="/student/profile"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2 px-3.5 py-1.5 text-slate-700 hover:bg-slate-50"
                      >
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>Profile Settings</span>
                      </Link>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          handleLogout();
                        }}
                        className="w-full flex items-center gap-2 px-3.5 py-1.5 text-academic-error hover:bg-red-50 font-semibold text-left"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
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
