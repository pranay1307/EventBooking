import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Ticket, CheckCircle2, BellRing, ArrowRight, Clock } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { SkeletonCard } from '../../components/common/SkeletonCard.jsx';

export const StudentDashboard = () => {
  const { user } = useAuth();
  const [passes, setPasses] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const [passesRes, notifRes] = await Promise.all([
          api.get('/registrations/my-passes'),
          api.get('/notifications')
        ]);
        setPasses(passesRes.data?.data || []);
        setNotifications(notifRes.data?.data?.notifications || []);
      } catch (err) {
        console.error('Failed to load student dashboard:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const registeredCount = passes.filter((p) => p.status === 'REGISTERED').length;
  const attendedCount = passes.filter((p) => p.status === 'ATTENDED').length;
  const recentUpcomingPasses = passes.filter((p) => p.status === 'REGISTERED').slice(0, 3);

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-8">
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
            Department of {user?.department} • Roll No: {user?.universityRollNo || 'N/A'}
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
            <span className="text-xs font-semibold text-slate-500 block">Notifications</span>
            <span className="text-2xl font-black text-slate-900">{notifications.length}</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Upcoming Passes & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Upcoming Passes Preview */}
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

        {/* Notifications Column */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <BellRing className="w-4 h-4 text-academic-blue" />
              <span>Recent Announcements & Alerts</span>
            </h2>
          </div>

          <div className="space-y-3 flex-grow text-xs text-slate-600">
            {notifications.slice(0, 5).map((notif) => (
              <div key={notif._id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-900 block mb-0.5">{notif.title}</span>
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
