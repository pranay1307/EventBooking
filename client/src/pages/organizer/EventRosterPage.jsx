import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Users, Search, Download, ArrowLeft, CheckCircle2, Clock } from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const EventRosterPage = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    const fetchRoster = async () => {
      setLoading(true);
      try {
        const [eventRes, rosterRes] = await Promise.all([
          api.get(`/events/${id}`),
          api.get(`/registrations/events/${id}/roster?status=${statusFilter}&search=${search}`)
        ]);
        setEvent(eventRes.data?.data);
        setRoster(rosterRes.data?.data || []);
      } catch (err) {
        console.error('Failed to load roster:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchRoster();
  }, [id, statusFilter, search]);

  const handleExportCSV = () => {
    const csvUrl = `${api.defaults.baseURL}/registrations/events/${id}/export-csv`;
    window.open(csvUrl, '_blank');
  };

  const totalRegistered = roster.length;
  const totalAttended = roster.filter((r) => r.status === 'ATTENDED').length;

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header Breadcrumb */}
      <div>
        <Link
          to="/organizer/events"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-academic-blue mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Manage Events</span>
        </Link>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Attendee Roster: {event?.title || 'Loading...'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {totalAttended} of {totalRegistered} attendees verified • Capacity: {event?.maxCapacity}
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={Download}
            onClick={handleExportCSV}
          >
            Export Attendee CSV
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 justify-between items-center text-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by student name, roll no, or ticket..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue text-xs"
          />
        </div>

        <div className="flex space-x-1.5 w-full sm:w-auto">
          {['ALL', 'REGISTERED', 'ATTENDED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-academic-navy text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Roster Table */}
      {loading ? (
        <div className="py-16 text-center text-xs text-slate-500">Loading roster...</div>
      ) : roster.length > 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="px-5 py-3">Ticket ID</th>
                  <th className="px-5 py-3">Student Name</th>
                  <th className="px-5 py-3">Roll Number</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Checked-In At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roster.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-bold text-slate-900">{r.ticketNumber}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{r.studentId?.fullName}</td>
                    <td className="px-5 py-3.5 font-mono">{r.studentId?.universityRollNo || 'N/A'}</td>
                    <td className="px-5 py-3.5">{r.studentId?.department} (Year {r.studentId?.year || 1})</td>
                    <td className="px-5 py-3.5">{r.studentId?.phoneNumber}</td>
                    <td className="px-5 py-3.5">
                      <Badge variant={r.status === 'ATTENDED' ? 'success' : 'warning'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono">
                      {r.checkedInAt ? new Date(r.checkedInAt).toLocaleTimeString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={Users}
          title="No attendees found"
          description="No students have registered matching this query."
        />
      )}
    </div>
  );
};
