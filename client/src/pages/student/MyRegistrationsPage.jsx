import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Calendar, MapPin, CheckCircle, XCircle } from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const MyRegistrationsPage = () => {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    const fetchRegistrations = async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/registrations/my-passes?status=${statusFilter}`);
        setRegistrations(data.data || []);
      } catch (err) {
        console.error('Failed to load registrations:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchRegistrations();
  }, [statusFilter]);

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            My Registration History
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Complete record of your past and upcoming campus event registrations.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex space-x-1.5 text-xs">
          {['ALL', 'REGISTERED', 'ATTENDED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-academic-navy text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 animate-pulse space-y-4">
          <div className="h-6 bg-slate-200 rounded w-1/4"></div>
          <div className="h-10 bg-slate-100 rounded w-full"></div>
          <div className="h-10 bg-slate-100 rounded w-full"></div>
        </div>
      ) : registrations.length > 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="px-5 py-3">Ticket ID</th>
                  <th className="px-5 py-3">Event Title</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Venue</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {registrations.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-bold text-slate-900">{r.ticketNumber}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{r.eventId?.title || 'Unknown Event'}</td>
                    <td className="px-5 py-3.5">
                      {new Date(r.eventId?.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                    <td className="px-5 py-3.5">{r.eventId?.venueRef?.name || 'Campus Venue'}</td>
                    <td className="px-5 py-3.5">
                      {r.status === 'ATTENDED' ? (
                        <Badge variant="success">Attended</Badge>
                      ) : r.status === 'CANCELLED' ? (
                        <Badge variant="danger">Cancelled</Badge>
                      ) : (
                        <Badge variant="warning">Registered</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to="/student/tickets"
                        className="text-academic-blue font-semibold hover:underline"
                      >
                        View Ticket
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="No registrations found"
          description="You don't have any event records matching this filter."
        />
      )}
    </div>
  );
};
