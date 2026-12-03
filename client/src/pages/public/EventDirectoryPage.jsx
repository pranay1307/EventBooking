import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, AlertCircle, RefreshCw } from 'lucide-react';
import api from '../../services/api.js';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { EventCard } from '../../components/events/EventCard.jsx';
import { SkeletonCard } from '../../components/common/SkeletonCard.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const EventDirectoryPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { campusConfig } = useCampusConfig();

  const [events, setEvents] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });

  const currentCategory = searchParams.get('category') || 'All';
  const currentDepartment = searchParams.get('department') || 'All';
  const currentClubId = searchParams.get('clubId') || 'All';
  const currentSearch = searchParams.get('search') || '';
  const currentUpcoming = searchParams.get('upcoming') || 'true';
  const currentDateFrom = searchParams.get('dateFrom') || '';
  const currentDateTo = searchParams.get('dateTo') || '';
  const currentPage = parseInt(searchParams.get('page') || '1', 10);

  const categories = ['All', ...(campusConfig.eventCategories || ['Technical', 'Hackathon', 'Cultural', 'Sports', 'Workshop', 'Seminar'])];
  const departments = ['All', ...(campusConfig.departments || []).filter((d) => d !== 'Administration')];

  useEffect(() => {
    api.get('/clubs').then((res) => setClubs(res.data?.data || [])).catch(() => {});
  }, []);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const queryParams = new URLSearchParams();
      if (currentCategory !== 'All') queryParams.append('category', currentCategory);
      if (currentDepartment !== 'All') queryParams.append('department', currentDepartment);
      if (currentClubId !== 'All') queryParams.append('clubId', currentClubId);
      if (currentSearch) queryParams.append('search', currentSearch);
      if (currentUpcoming === 'true') queryParams.append('upcoming', 'true');
      if (currentDateFrom) queryParams.append('dateFrom', currentDateFrom);
      if (currentDateTo) queryParams.append('dateTo', currentDateTo);
      queryParams.append('page', currentPage);
      queryParams.append('limit', 9);

      const { data } = await api.get(`/events?${queryParams.toString()}`);
      setEvents(data.data || []);
      setPagination(data.pagination || { currentPage: 1, totalPages: 1, totalItems: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load event directory.');
    } finally {
      setLoading(false);
    }
  }, [currentCategory, currentDepartment, currentClubId, currentSearch, currentUpcoming, currentDateFrom, currentDateTo, currentPage]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const updateParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'All') {
      if (key === 'category' || key === 'department' || key === 'clubId') next.delete(key);
      else next.set(key, val);
    } else {
      next.set(key, val);
    }
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Campus Calendar — {campusConfig.campusName}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-academic-navy tracking-tight">
            Explore Campus Events
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Browse verified workshops, technical hackathons, cultural festivals, and departmental activities.
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm mb-8 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search events by title, keyword, or tags..."
                value={currentSearch}
                onChange={(e) => {
                  const next = new URLSearchParams(searchParams);
                  if (e.target.value) next.set('search', e.target.value);
                  else next.delete('search');
                  next.set('page', '1');
                  setSearchParams(next);
                }}
                className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={currentDepartment}
                onChange={(e) => updateParam('department', e.target.value)}
                aria-label="Filter by Department"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>{d === 'All' ? 'All Departments' : d}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={currentClubId}
                onChange={(e) => updateParam('clubId', e.target.value)}
                aria-label="Filter by Club"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              >
                <option value="All">All Clubs</option>
                {clubs.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <input
                type="date"
                aria-label="From Date"
                value={currentDateFrom}
                onChange={(e) => {
                  const next = new URLSearchParams(searchParams);
                  if (e.target.value) next.set('dateFrom', e.target.value);
                  else next.delete('dateFrom');
                  next.set('page', '1');
                  setSearchParams(next);
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={currentUpcoming}
                onChange={(e) => updateParam('upcoming', e.target.value)}
                aria-label="Filter by Timeframe"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              >
                <option value="true">Upcoming</option>
                <option value="false">All Events</option>
              </select>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => updateParam('category', cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  currentCategory === cat
                    ? 'bg-academic-navy text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Error State */}
        {error ? (
          <div className="p-6 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-academic-error">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-5 h-5" />
              <span>{error}</span>
            </div>
            <button
              onClick={fetchEvents}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded bg-white border border-red-200 font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : events.length > 0 ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {events.map((evt) => (
                <EventCard key={evt._id} event={evt} />
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
                <div>
                  Showing Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} events)
                </div>
                <div className="flex space-x-2">
                  <button
                    disabled={pagination.currentPage <= 1}
                    onClick={() => updateParam('page', (pagination.currentPage - 1).toString())}
                    className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    disabled={pagination.currentPage >= pagination.totalPages}
                    onClick={() => updateParam('page', (pagination.currentPage + 1).toString())}
                    className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title="No events match your criteria"
            description="Try modifying your search keywords, date filter, or switching category filters."
            action={
              <button
                onClick={() => setSearchParams({ upcoming: 'false' })}
                className="px-4 py-2 bg-academic-navy text-white rounded-lg text-xs font-semibold"
              >
                Reset Filters
              </button>
            }
          />
        )}
      </div>
    </div>
  );
};
