import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Filter, Calendar, MapPin, SlidersHorizontal } from 'lucide-react';
import api from '../../services/api.js';
import { EventCard } from '../../components/events/EventCard.jsx';
import { SkeletonCard } from '../../components/common/SkeletonCard.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const EventDirectoryPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });

  const currentCategory = searchParams.get('category') || 'All';
  const currentSearch = searchParams.get('search') || '';
  const currentUpcoming = searchParams.get('upcoming') || 'true';
  const currentPage = parseInt(searchParams.get('page') || '1', 10);

  const categories = ['All', 'Technical', 'Hackathon', 'Cultural', 'Sports', 'Workshop', 'Seminar'];

  useEffect(() => {
    const fetchEvents = async () => {
      setLoading(true);
      try {
        const queryParams = new URLSearchParams();
        if (currentCategory !== 'All') queryParams.append('category', currentCategory);
        if (currentSearch) queryParams.append('search', currentSearch);
        if (currentUpcoming === 'true') queryParams.append('upcoming', 'true');
        queryParams.append('page', currentPage);
        queryParams.append('limit', 9);

        const { data } = await api.get(`/events?${queryParams.toString()}`);
        setEvents(data.data || []);
        setPagination(data.pagination || { currentPage: 1, totalPages: 1, totalItems: 0 });
      } catch (err) {
        console.error('Failed to load events:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchEvents();
  }, [currentCategory, currentSearch, currentUpcoming, currentPage]);

  const handleCategoryChange = (cat) => {
    searchParams.set('category', cat);
    searchParams.set('page', '1');
    setSearchParams(searchParams);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    searchParams.set('page', '1');
    setSearchParams(searchParams);
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Breadcrumb & Title */}
        <div className="mb-6">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Campus Calendar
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
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="flex-grow relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search events by title, keyword, or club..."
                value={searchParams.get('search') || ''}
                onChange={(e) => {
                  searchParams.set('search', e.target.value);
                  setSearchParams(searchParams);
                }}
                className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </form>

            {/* Upcoming Toggle */}
            <div className="flex items-center space-x-2">
              <select
                value={currentUpcoming}
                onChange={(e) => {
                  searchParams.set('upcoming', e.target.value);
                  searchParams.set('page', '1');
                  setSearchParams(searchParams);
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              >
                <option value="true">Upcoming Events Only</option>
                <option value="false">All Events (Past & Present)</option>
              </select>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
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

        {/* Event Cards Grid */}
        {loading ? (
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

            {/* Pagination Controls */}
            {pagination.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
                <div>
                  Showing Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} events)
                </div>
                <div className="flex space-x-2">
                  <button
                    disabled={pagination.currentPage <= 1}
                    onClick={() => {
                      searchParams.set('page', (pagination.currentPage - 1).toString());
                      setSearchParams(searchParams);
                    }}
                    className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    disabled={pagination.currentPage >= pagination.totalPages}
                    onClick={() => {
                      searchParams.set('page', (pagination.currentPage + 1).toString());
                      setSearchParams(searchParams);
                    }}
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
            description="Try modifying your search keywords or switching category filters."
            action={
              <button
                onClick={() => {
                  searchParams.delete('search');
                  searchParams.set('category', 'All');
                  setSearchParams(searchParams);
                }}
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
