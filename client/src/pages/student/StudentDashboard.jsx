import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Ticket, CheckCircle2, BellRing, ArrowRight, CheckCheck, AlertTriangle } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';

export const StudentDashboard = () => {
  const { user, setUnreadCount: setGlobalUnreadCount } = useAuth();
  const [passes, setPasses] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [passesRes, notifRes, invitesRes] = await Promise.all([
        api.get('/registrations/my-passes'),
        api.get('/notifications'),
        api.get('/invitations/my').catch(() => ({ data: { data: [] } }))
      ]);
      setPasses(passesRes.data?.data || []);
      setNotifications(notifRes.data?.data?.notifications || []);
      const nextUnread = notifRes.data?.data?.unreadCount || 0;
      setUnreadCount(nextUnread);
      setGlobalUnreadCount(nextUnread);
      setPendingInvites(invitesRes.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load dashboard records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleMarkAsRead = async (notifId) => {
    try {
      await api.patch(`/notifications/${notifId}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === notifId ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => {
        const next = Math.max(0, prev - 1);
        setGlobalUnreadCount(next);
        return next;
      });
    } catch {
      // Non-critical
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      setGlobalUnreadCount(0);
    } catch {
      // Non-critical
    }
  };

  const registeredCount = passes.filter(
    (p) => (p.effectiveStatus || p.status) === 'REGISTERED' && !p.isExpired
  ).length;
  const attendedCount = passes.filter((p) => (p.effectiveStatus || p.status) === 'ATTENDED').length;
  const recentUpcomingPasses = passes
    .filter((p) => (p.effectiveStatus || p.status) === 'REGISTERED' && !p.isExpired)
    .slice(0, 3);

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-8">
      {/* Incomplete Legacy Profile Alert */}
      {user && user.profileComplete === false && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center space-x-2.5">
            <AlertTriangle className="w-5 h-5 text-academic-warning flex-shrink-0" />
            <span>
              <strong>Profile Incomplete:</strong> Please complete your University Roll Number and academic details before registering for campus events.
            </span>
          </div>
          <Link
            to="/student/profile"
            className="px-3 py-1.5 rounded-lg bg-academic-navy text-white font-semibold hover:bg-slate-800 flex-shrink-0"
          >
            Complete Profile &rarr;
          </Link>
        </div>
      )}

      {/* Pending Team Invitations Banner (QA-020) */}
      {pendingInvites.length > 0 && (
        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-indigo-950">
          <div className="flex items-center space-x-2.5">
            <BellRing className="w-5 h-5 text-indigo-600 flex-shrink-0" />
            <span>
              <strong>
                You have {pendingInvites.length} pending organizing team{' '}
                {pendingInvites.length === 1 ? 'invitation' : 'invitations'}:
              </strong>{' '}
              {pendingInvites.map((inv) => `${inv.clubId?.name || 'Organization'} (${inv.role.replace('_', ' ')})`).join(', ')}.
            </span>
          </div>
          <Link
            to="/student/profile"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 flex-shrink-0"
          >
            Review & Respond &rarr;
          </Link>
        </div>
      )}

      {/* Welcome Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-xs font-bold text-academic-blue uppercase tracking-wider block mb-1">
            Student Portal
          </span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Welcome back, {user?.fullName?.split(' ')[0]}!
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Department of {user?.department} • Roll No: {user?.universityRollNo || 'Pending Completion'}
          </p>
        </div>

        <Link
          to="/events"
          className="px-4 py-2 bg-academic-navy hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors inline-flex items-center space-x-1.5"
        >
          <span>Explore Upcoming Events</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-academic-error flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchDashboardData} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-academic-blue flex items-center justify-center">
            <Ticket className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Active Bookings</span>
            <span className="text-2xl font-black text-slate-900">{registeredCount}</span>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-academic-success flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Events Attended</span>
            <span className="text-2xl font-black text-slate-900">{attendedCount}</span>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
            <BellRing className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Unread Notifications</span>
            <span className="text-2xl font-black text-slate-900">{unreadCount}</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Upcoming Passes & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Ticket className="w-4 h-4 text-academic-blue" />
              <span>Upcoming Event Passes</span>
            </h2>
            <Link to="/student/tickets" className="text-xs font-semibold text-academic-blue hover:underline">
              View All Passes &rarr;
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              <div className="h-20 bg-slate-100 animate-pulse rounded-lg" />
              <div className="h-20 bg-slate-100 animate-pulse rounded-lg" />
            </div>
          ) : recentUpcomingPasses.length > 0 ? (
            <div className="space-y-3">
              {recentUpcomingPasses.map((pass) => (
                <div
                  key={pass._id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300 transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                >
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      {pass.eventId?.category || 'Event'} • Ticket #{pass.ticketNumber}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                      {pass.eventId?.title}
                    </h3>
                    <span className="text-xs text-slate-600 block mt-0.5">
                      {new Date(pass.eventId?.startDate).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })} • {pass.eventId?.venueRef?.name}
                    </span>
                  </div>

                  <Link
                    to="/student/tickets"
                    className="px-3 py-1.5 rounded-lg bg-academic-navy text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                  >
                    Show QR Pass
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-slate-500">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p>You have no active event bookings.</p>
              <Link to="/events" className="text-academic-blue font-semibold hover:underline mt-1 block">
                Discover campus events now
              </Link>
            </div>
          )}
        </div>

        {/* Interactive Notifications Column */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <BellRing className="w-4 h-4 text-academic-blue" />
              <span>Notifications ({unreadCount} unread)</span>
            </h2>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="inline-flex items-center space-x-1 text-[11px] font-semibold text-academic-blue hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="space-y-3 flex-grow text-xs text-slate-600">
            {notifications.slice(0, 6).map((notif) => (
              <div
                key={notif._id}
                className={`p-3 rounded-lg border transition-colors ${notif.isRead ? 'bg-slate-50 border-slate-200' : 'bg-blue-50/70 border-blue-200'
                  }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-slate-900 block mb-0.5">{notif.title}</span>
                  {!notif.isRead && (
                    <button
                      onClick={() => handleMarkAsRead(notif._id)}
                      className="text-[10px] font-semibold text-academic-blue hover:underline flex-shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <p className="line-clamp-2 text-slate-600">{notif.message}</p>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  {new Date(notif.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            ))}

            {notifications.length === 0 && (
              <div className="text-center py-8 text-xs text-slate-500">
                No recent notifications.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
