import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Users, Search, Download, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const EventRosterPage = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [roster, setRoster] = useState([]);
  const [summary, setSummary] = useState({ totalActiveRegistrations: 0, totalAttended: 0 });
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const fetchRoster = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());
      params.append('page', page);
      params.append('limit', 20);

      const [eventRes, rosterRes] = await Promise.all([
        api.get(`/events/${id}`),
        api.get(`/registrations/events/${id}/roster?${params.toString()}`)
      ]);
      setEvent(eventRes.data?.data);
      setRoster(rosterRes.data?.data || []);
      setSummary(rosterRes.data?.summary || { totalActiveRegistrations: 0, totalAttended: 0 });
      setPagination(rosterRes.data?.pagination || { currentPage: 1, totalPages: 1, totalItems: 0 });
    } catch (err) {
      console.error('Failed to load roster:', err);
    } finally {
      setLoading(false);
    }
  }, [id, statusFilter, search, page]);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const response = await api.get(`/registrations/events/${id}/export-csv`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      const safeTitle = (event?.title || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_');
      link.setAttribute('download', `${safeTitle}_Attendees.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to export attendee CSV.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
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
              {summary.totalAttended} of {summary.totalActiveRegistrations} attendees verified • Capacity: {event?.maxCapacity}
            </p>
          </div>

          <Button variant="outline" size="sm" icon={Download} loading={exporting} onClick={handleExportCSV}>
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
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue text-xs"
          />
        </div>

        <div className="flex space-x-1.5 w-full sm:w-auto">
          {['ALL', 'REGISTERED', 'ATTENDED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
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
                    <td className="px-5 py-3.5">
                      {r.studentId?.department} (Yr {r.studentId?.year || '-'} {r.studentId?.section || ''})
                    </td>
                    <td className="px-5 py-3.5">{r.studentId?.phoneNumber}</td>
                    <td className="px-5 py-3.5">
                      <Badge
                        variant={
                          r.status === 'ATTENDED' ? 'success' : r.status === 'CANCELLED' ? 'danger' : 'warning'
                        }
                      >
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

          {pagination.totalPages > 1 && (
            <div className="p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>
                Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} matching records)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={ChevronLeft}
                  disabled={pagination.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={ChevronRight}
                  disabled={pagination.currentPage >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Users}
          title="No attendees found"
          description="No registrations match this search or status filter."
        />
      )}
    </div>
  );
};
