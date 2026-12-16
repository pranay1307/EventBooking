import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, Outlet } from 'react-router-dom';
import {
  Calendar,
  LayoutDashboard,
  Ticket,
  ClipboardList,
  User,
  PlusCircle,
  QrCode,
  Shield,
  ShieldCheck,
  Building,
  Users,
  BarChart3,
  FileText,
  LogOut,
  Bell,
  Menu,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export const DashboardLayout = () => {
  const { user, isOrganizer, isClubHead, isScannerAuthorized, isAdmin, unreadCount, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const studentNav = [
    { name: 'Overview', path: '/student/dashboard', icon: LayoutDashboard },
    { name: 'My Tickets & Passes', path: '/student/tickets', icon: Ticket },
    { name: 'My Registrations', path: '/student/registrations', icon: ClipboardList },
    { name: 'Notifications', path: '/notifications', icon: Bell },
    { name: 'Profile Settings', path: '/student/profile', icon: User }
  ];

  const organizerNav = [
    { name: 'Organizer Hub', path: '/organizer/dashboard', icon: LayoutDashboard },
    ...(isClubHead ? [{ name: 'Club Leadership', path: '/club-head/dashboard', icon: Shield }] : []),
    { name: 'Create Proposal', path: '/organizer/events/new', icon: PlusCircle },
    { name: 'Manage Events', path: '/organizer/events', icon: Calendar },
    { name: 'Gate Scanner', path: '/organizer/scanner', icon: QrCode },
    { name: 'My Profile', path: '/student/profile', icon: User }
  ];

  const clubHeadNav = [
    { name: 'Club Head Hub', path: '/club-head/dashboard', icon: Shield },
    ...(isOrganizer ? [{ name: 'Organizer Hub', path: '/organizer/dashboard', icon: LayoutDashboard }] : []),
    ...(isOrganizer ? [{ name: 'Create Proposal', path: '/organizer/events/new', icon: PlusCircle }] : []),
    ...(isOrganizer ? [{ name: 'Manage Events', path: '/organizer/events', icon: Calendar }] : []),
    { name: 'My Profile', path: '/student/profile', icon: User }
  ];

  const volunteerScannerNav = [
    { name: 'Gate Scanner Hub', path: '/organizer/scanner', icon: QrCode },
    { name: 'Student Overview', path: '/student/dashboard', icon: LayoutDashboard },
    { name: 'My Profile', path: '/student/profile', icon: User }
  ];

  const adminNav = [
    { name: 'Admin Console', path: '/admin/dashboard', icon: LayoutDashboard },
    { name: 'Event Approvals', path: '/admin/proposals', icon: ShieldCheck },
    { name: 'Clubs & Societies', path: '/admin/clubs', icon: Users },
    { name: 'User Management', path: '/admin/users', icon: User },
    { name: 'Campus Venues', path: '/admin/venues', icon: Building },
    { name: 'Institutional Analytics', path: '/admin/analytics', icon: BarChart3 },
    { name: 'Audit Logs', path: '/admin/audit-logs', icon: FileText }
  ];

  let currentNav = studentNav;
  if (location.pathname.startsWith('/admin') && isAdmin) {
    currentNav = adminNav;
  } else if ((location.pathname.startsWith('/club-head') || location.pathname === '/organizer/clubs') && isClubHead) {
    currentNav = clubHeadNav;
  } else if (location.pathname.startsWith('/organizer') && !isOrganizer && isScannerAuthorized) {
    currentNav = volunteerScannerNav;
  } else if (location.pathname.startsWith('/organizer') && isOrganizer) {
    currentNav = organizerNav;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row overflow-x-hidden">
      {/* Mobile & Tablet Top Header (320px - 1023px) */}
      <div className="lg:hidden sticky top-0 z-30 bg-academic-navy text-white px-4 py-3 flex items-center justify-between border-b border-slate-800 shadow-sm print:hidden">
        <Link to="/" className="flex items-center space-x-2 min-w-0">
          <Calendar className="w-5 h-5 text-academic-blue flex-shrink-0" />
          <span className="font-bold text-sm tracking-tight truncate">EventNest Portal</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label="Toggle sidebar navigation"
          aria-expanded={sidebarOpen}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile/Tablet Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] lg:static lg:w-60 xl:w-64 bg-academic-navy text-slate-300 flex-shrink-0 flex flex-col justify-between border-r border-slate-800 overflow-y-auto transition-transform duration-200 print:hidden ${
          sidebarOpen ? 'translate-x-0 flex' : '-translate-x-full hidden lg:flex lg:translate-x-0'
        }`}
      >
        <div>
          {/* Brand header */}
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <Link to="/" className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded bg-academic-blue flex items-center justify-center text-white">
                <Calendar className="w-4 h-4" />
              </div>
              <span className="font-bold text-white tracking-tight text-base">EventNest</span>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation drawer"
              className="lg:hidden p-1 rounded text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User Brief Info */}
          <div className="p-4 bg-slate-900/60 border-b border-slate-800">
            <div className="text-xs font-bold text-white truncate">{user?.fullName}</div>
            <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <span className="inline-block text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-blue-900/50 text-blue-300 border border-blue-800">
                {user?.role}
              </span>
              {isClubHead && !isAdmin && (
                <span className="inline-block text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-indigo-900/60 text-indigo-200 border border-indigo-700">
                  Club Head
                </span>
              )}
              {isScannerAuthorized && !isOrganizer && (
                <span className="inline-block text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-200 border border-emerald-700">
                  Volunteer
                </span>
              )}
            </div>
          </div>

          {/* Portal Switcher for Multi-Role & Scoped Capability Users (EN-001C, GC-006) */}
          {(isOrganizer || isClubHead || isScannerAuthorized || isAdmin) && (
            <div className="p-2 border-b border-slate-800 flex flex-wrap gap-1 text-[11px]">
              <Link
                to="/student/dashboard"
                className={`px-2 py-1 rounded ${
                  location.pathname.startsWith('/student') ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Student
              </Link>
              {isOrganizer && (
                <Link
                  to="/organizer/dashboard"
                  className={`px-2 py-1 rounded ${
                    location.pathname.startsWith('/organizer') && location.pathname !== '/organizer/clubs'
                      ? 'bg-slate-800 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Organizer
                </Link>
              )}
              {isClubHead && (
                <Link
                  to="/club-head/dashboard"
                  className={`px-2 py-1 rounded ${
                    location.pathname.startsWith('/club-head') || location.pathname === '/organizer/clubs'
                      ? 'bg-slate-800 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Club Head
                </Link>
              )}
              {isScannerAuthorized && !isOrganizer && (
                <Link
                  to="/organizer/scanner"
                  className={`px-2 py-1 rounded ${
                    location.pathname.includes('scanner') ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Scanner
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin/dashboard"
                  className={`px-2 py-1 rounded ${
                    location.pathname.startsWith('/admin') ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Admin
                </Link>
              )}
            </div>
          )}

          {/* Nav Links */}
          <nav className="p-3 space-y-1">
            {currentNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-academic-blue text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="flex-1">{item.name}</span>
                  {item.path === '/notifications' && unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold leading-none rounded-full bg-red-600 text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Actions */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          <Link
            to="/events"
            className="flex items-center space-x-2 px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors"
          >
            <Calendar className="w-4 h-4" />
            <span>Public Event Feed</span>
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center space-x-2 w-full px-3 py-1.5 text-xs text-academic-error hover:bg-red-950/30 rounded-lg transition-colors text-left"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area (min-w-0 prevents flex child horizontal overflow on mobile/tablet) */}
      <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
};
