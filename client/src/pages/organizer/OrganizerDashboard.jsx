import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  PlusCircle,
  Clock,
  CheckCircle2,
  Users,
  QrCode,
  ArrowRight,
  AlertCircle
} from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';

export const OrganizerDashboard = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrganizerEvents = async () => {
      setLoading(true);
      try {
        const { data } = await api.get('/events/my-events');
        setEvents(data.data || []);
      } catch (err) {
        console.error('Failed to load organizer events:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchOrganizerEvents();
  }, []);

  const totalEvents = events.length;
  const approvedEvents = events.filter((e) => {
    const eff = e.effectiveStatus || e.status;
    return eff === 'APPROVED' || eff === 'ONGOING';
  }).length;
  const pendingEvents = events.filter((e) => e.status === 'PENDING_APPROVAL').length;
  const draftEvents = events.filter((e) => e.status === 'DRAFT').length;

  const totalRegistered = events.reduce((sum, e) => sum + (e.registeredCount || 0), 0);

  const primaryMembership = user?.capabilities?.clubMemberships?.[0] || null;
  const effectiveRoleLabel = primaryMembership
    ? `${primaryMembership.role.replace('_', ' ')}${primaryMembership.designation ? ` · ${primaryMembership.designation}` : ''}`
    : user?.role === 'Admin'
    ? 'Campus Administrator'
    : 'Event Organizer';

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-8">
      {/* Welcome Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          {primaryMembership?.clubLogoUrl && (
            <img
              src={primaryMembership.clubLogoUrl}
              alt={primaryMembership.clubName || 'Organization logo'}
              className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-slate-50 flex-shrink-0"
            />
          )}
          <div className="min-w-0">
            <span className="text-xs font-bold text-academic-blue uppercase tracking-wider block mb-1">
              {primaryMembership?.clubName ? `${primaryMembership.clubName} · ` : ''}
              {effectiveRoleLabel}
            </span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Organizer Workspace — {user?.fullName}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {user?.department ? `Department of ${user.department} · ` : ''}Propose campus events, manage rosters, and scan venue passes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/organizer/events/new"
            className="px-4 py-2 bg-academic-navy hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors inline-flex items-center space-x-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create Event Proposal</span>
          </Link>
        </div>
      </div>

      {/* KPI Overview Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 block">Total Owned Events</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">{totalEvents}</span>
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-emerald-700 block">Live & Approved</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">{approvedEvents}</span>
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-amber-700 block">Pending Admin Review</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">{pendingEvents}</span>
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-academic-blue block">Total Registrations</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">{totalRegistered}</span>
        </div>
      </div>

      {/* Events Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex justify-between items-center pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Your Campus Event Proposals</h2>
            <p className="text-xs text-slate-500 mt-0.5">Manage drafts, track administrative approval, and access gate scanners.</p>
          </div>
          <Link to="/organizer/events" className="text-xs font-semibold text-academic-blue hover:underline">
            View All ({totalEvents}) &rarr;
          </Link>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading events...</div>
        ) : events.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Event Title</th>
                  <th className="px-4 py-3">Venue</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.slice(0, 5).map((evt) => (
                  <tr key={evt._id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3.5 font-bold text-slate-900 line-clamp-1">{evt.title}</td>
                    <td className="px-4 py-3.5">{evt.venueRef?.name || 'Venue TBD'}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {new Date(evt.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={
                          evt.status === 'APPROVED' ? 'success' : evt.status === 'PENDING_APPROVAL' ? 'warning' : evt.status === 'REJECTED' ? 'danger' : 'default'
                        }
                      >
                        {evt.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800">
                      {evt.registeredCount || 0} / {evt.maxCapacity}
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {evt.status === 'APPROVED' && (
                        <>
                          <Link
                            to={`/organizer/events/${evt._id}/roster`}
                            className="text-academic-blue font-semibold hover:underline"
                          >
                            Roster
                          </Link>
                          <span className="text-slate-300">|</span>
                          <Link
                            to={`/organizer/events/${evt._id}/scanner`}
                            className="text-emerald-700 font-semibold hover:underline"
                          >
                            Scan Passes
                          </Link>
                        </>
                      )}
                      {(evt.status === 'DRAFT' || evt.status === 'PENDING_APPROVAL' || evt.status === 'REJECTED') && (
                        <Link
                          to={`/organizer/events/${evt._id}/edit`}
                          className="text-slate-700 font-semibold hover:underline"
                        >
                          Manage
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl bg-slate-50">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700">You haven't proposed any campus events yet.</p>
            <Link
              to="/organizer/events/new"
              className="mt-3 inline-block px-4 py-2 bg-academic-navy text-white rounded-lg text-xs font-semibold"
            >
              Submit Your First Proposal
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
