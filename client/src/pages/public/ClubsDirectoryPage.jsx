import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Building2, Search, Calendar, ArrowRight, Users } from 'lucide-react';
import api from '../../services/api.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { Badge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Modal } from '../../components/common/Modal.jsx';

export const ClubsDirectoryPage = () => {
  useDocumentTitle('Clubs & Societies — EventNest', 'Explore active campus clubs, societies, and organizing committees on EventNest.');
  const [searchParams, setSearchParams] = useSearchParams();
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const rawType = searchParams.get('type') || 'ALL';
  const typeFilter = ['ALL', 'CLUB', 'SOCIETY', 'DEPARTMENT_CELL', 'TEMPORARY_TEAM'].includes(rawType) ? rawType : 'ALL';
  const search = searchParams.get('q') || '';

  const setTypeFilter = (nextType) => {
    const next = new URLSearchParams(searchParams);
    if (!nextType || nextType === 'ALL') next.delete('type');
    else next.set('type', nextType);
    setSearchParams(next, { replace: true });
  };

  const setSearch = (nextSearch) => {
    const next = new URLSearchParams(searchParams);
    if (!nextSearch) next.delete('q');
    else next.set('q', nextSearch);
    setSearchParams(next, { replace: true });
  };

  const [selectedClub, setSelectedClub] = useState(null);
  const [clubEvents, setClubEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  useEffect(() => {
    const fetchClubs = async () => {
      setLoading(true);
      try {
        const { data } = await api.get('/clubs?status=ACTIVE');
        setClubs(data.data || []);
      } catch (err) {
        console.error('Failed to fetch clubs:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchClubs();
  }, []);

  const handleViewClubEvents = async (club) => {
    setSelectedClub(club);
    setLoadingEvents(true);
    setClubEvents([]);
    try {
      const { data } = await api.get(`/clubs/${club._id}/events`);
      setClubEvents(data.data || []);
    } catch {
      setClubEvents([]);
    } finally {
      setLoadingEvents(false);
    }
  };

  const filteredClubs = clubs.filter((c) => {
    const matchesType = typeFilter === 'ALL' || c.organizationType === typeFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q) ||
      c.department?.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-academic-indigo block mb-1">
            Campus Organizations
          </span>
          <h1 className="text-3xl font-black text-academic-navy tracking-tight">
            Clubs &amp; Societies Directory
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Discover active student clubs, departmental societies, and upcoming campus events they organize.
          </p>
        </div>

        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-academic-blue hover:underline"
        >
          <span>Browse All Upcoming Events</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { id: 'ALL', label: 'All Organizations' },
            { id: 'CLUB', label: 'Clubs' },
            { id: 'SOCIETY', label: 'Societies' },
            { id: 'DEPARTMENT_CELL', label: 'Department Cells' },
            { id: 'TEMPORARY_TEAM', label: 'Festival & Event Teams' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                typeFilter === tab.id
                  ? 'bg-academic-navy text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search clubs, societies, departments..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
          />
        </div>
      </div>

      {/* Club Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-56 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredClubs.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredClubs.map((club) => (
            <div
              key={club._id}
              className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition-shadow"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {club.logoUrl ? (
                      <img
                        src={club.logoUrl}
                        alt={`${club.name} logo`}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-slate-50 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-academic-navy text-white flex items-center justify-center font-bold text-base flex-shrink-0">
                        {club.name?.charAt(0)?.toUpperCase() || 'C'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <Badge variant="navy">{club.organizationType?.replace('_', ' ') || 'CLUB'}</Badge>
                      {club.department && (
                        <span className="text-[11px] text-slate-500 block mt-1 truncate">
                          {club.department}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <h2 className="text-base font-bold text-slate-900 tracking-tight">{club.name}</h2>
                <p className="text-xs text-slate-600 mt-1.5 line-clamp-3 leading-relaxed">
                  {club.description}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleViewClubEvents(club)}
                  className="text-xs font-semibold text-academic-navy hover:text-academic-indigo inline-flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>View Upcoming Events</span>
                </button>
                <Link
                  to={`/events?clubId=${club._id}`}
                  className="text-xs font-semibold text-academic-blue hover:underline inline-flex items-center gap-1"
                >
                  <span>Browse Club Events</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Building2}
          title="No active clubs found"
          description="No active campus clubs or societies match your current filter."
        />
      )}

      {/* Club Upcoming Events Modal (Public metadata only — never exposes private member lists) */}
      <Modal
        isOpen={Boolean(selectedClub)}
        onClose={() => setSelectedClub(null)}
        title={selectedClub ? `${selectedClub.name} — Upcoming Events` : 'Club Events'}
        size="lg"
      >
        {selectedClub && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">{selectedClub.description}</p>

            {loadingEvents ? (
              <div className="py-8 text-center text-slate-500">Loading public events...</div>
            ) : clubEvents.length > 0 ? (
              <div className="space-y-2.5">
                {clubEvents.map((evt) => (
                  <Link
                    key={evt._id}
                    to={`/events/${evt.slug || evt._id}`}
                    className="block p-3.5 rounded-xl border border-slate-200 hover:border-academic-blue bg-slate-50 hover:bg-blue-50/30 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-sm">{evt.title}</span>
                      <Badge variant="navy">{evt.category}</Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-3">
                      <span>{new Date(evt.startDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      {evt.venueRef?.name && <span>• {evt.venueRef.name}</span>}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-slate-500">
                <Users className="w-6 h-6 mx-auto mb-1.5 text-slate-400" />
                No upcoming public events scheduled for this organization yet.
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
