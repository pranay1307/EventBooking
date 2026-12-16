import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ArrowRight,
  Code,
  Sparkles,
  Trophy,
  BookOpen,
  Users,
  Compass,
  CheckCircle2,
  BellRing,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import api from '../../services/api.js';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { EventCard, getEventBannerImage } from '../../components/events/EventCard.jsx';
import { SkeletonCard } from '../../components/common/SkeletonCard.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

const CATEGORY_META = {
  Technical: { icon: Code, desc: 'Coding & Systems', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  Hackathon: { icon: Sparkles, desc: '24h Challenges', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  Cultural: { icon: Users, desc: 'Music & Arts', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  Sports: { icon: Trophy, desc: 'Athletics & Games', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  Workshop: { icon: BookOpen, desc: 'Hands-on Labs', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Seminar: { icon: Compass, desc: 'Guest Lectures', color: 'bg-purple-50 text-purple-700 border-purple-200' }
};

export const HomePage = () => {
  useDocumentTitle('Your campus. Your events. One place.');
  const { campusConfig } = useCampusConfig();
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchUpcoming = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [eventsRes, clubsRes] = await Promise.all([
        api.get('/events?upcoming=true&limit=6'),
        api.get('/clubs').catch(() => ({ data: { data: [] } }))
      ]);
      setUpcomingEvents(eventsRes.data.data || []);
      setClubs((clubsRes.data?.data || []).slice(0, 6));
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load campus events right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUpcoming();
  }, [fetchUpcoming]);

  const featuredEvent = upcomingEvents[0] || null;
  const gridEvents = upcomingEvents.slice(0, 3);
  const categories = (campusConfig.eventCategories || Object.keys(CATEGORY_META)).map((name) => ({
    name,
    ...(CATEGORY_META[name] || { icon: Calendar, desc: 'Campus Events', color: 'bg-slate-100 text-slate-700 border-slate-200' })
  }));

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200 py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded bg-slate-100 text-slate-700 text-xs font-semibold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-academic-blue"></span>
                <span>{campusConfig.campusTagline || 'Centralized Campus Event Portal'}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-academic-navy tracking-tight leading-tight">
                Discover events. <br />
                <span className="text-academic-blue">Connect with your campus.</span>
              </h1>

              <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-xl">
                The unified digital platform for technical symposiums, cultural fests, workshops, and sports tournaments at {campusConfig.campusName}. Transparent proposals, clash-free venue scheduling, and instant QR entry passes.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  to="/events"
                  className="inline-flex items-center justify-center space-x-2 px-5 py-3 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-sm transition-colors shadow-sm"
                >
                  <span>Explore Events</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center space-x-2 px-5 py-3 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-sm transition-colors"
                >
                  <span>Student Registration</span>
                </Link>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500 border-t border-slate-100">
                <div className="flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-academic-success" />
                  <span>OTP Verified Attendance</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-academic-success" />
                  <span>Zero Venue Clashes</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-academic-success" />
                  <span>Instant Scannable Passes</span>
                </div>
              </div>
            </div>

            {/* Dynamic Campus Event Spotlight */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-md bg-white">
                <img
                  src={
                    featuredEvent
                      ? getEventBannerImage(featuredEvent)
                      : 'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1000&q=80'
                  }
                  alt={featuredEvent ? featuredEvent.title : 'Campus Auditorium Event'}
                  className="w-full h-72 sm:h-80 object-cover"
                />
                <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3">
                  {loading ? (
                    <div className="space-y-1.5 w-full">
                      <div className="h-4 bg-slate-200 rounded w-2/3 animate-pulse" />
                      <div className="h-3 bg-slate-100 rounded w-1/2 animate-pulse" />
                    </div>
                  ) : featuredEvent ? (
                    <>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-academic-navy block truncate">
                          {featuredEvent.title}
                        </span>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {featuredEvent.venueRef?.name || 'Campus Venue'} • {featuredEvent.registeredCount || 0} / {featuredEvent.maxCapacity} Registered
                        </span>
                      </div>
                      <Link
                        to={`/events/${featuredEvent.slug || featuredEvent._id}`}
                        className="text-xs font-semibold text-academic-blue hover:underline inline-flex items-center space-x-1 flex-shrink-0"
                      >
                        <span>View Event</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </>
                  ) : (
                    <>
                      <div>
                        <span className="text-xs font-bold text-academic-navy block">
                          {campusConfig.campusName}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Browse approved campus activities & workshops
                        </span>
                      </div>
                      <Link
                        to="/events"
                        className="text-xs font-semibold text-academic-blue hover:underline inline-flex items-center space-x-1"
                      >
                        <span>Browse Events</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Navigation */}
      <section className="py-10 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">Event Categories</h2>
              <p className="text-xs text-slate-500 mt-0.5">Filter campus activities by focus area</p>
            </div>
            <Link to="/events" className="text-xs font-semibold text-academic-blue hover:underline mt-2 sm:mt-0">
              View Complete Directory &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {categories.map((c) => {
              const Icon = c.icon;
              return (
                <Link
                  key={c.name}
                  to={`/events?category=${encodeURIComponent(c.name)}`}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-academic-blue hover:shadow-sm transition-all group flex flex-col items-center text-center"
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-2.5 ${c.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 group-hover:text-academic-blue">
                    {c.name}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5">{c.desc}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Upcoming Campus Events */}
      <section className="py-12 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8">
            <div>
              <span className="text-xs font-bold text-academic-blue uppercase tracking-wider block mb-1">
                Live Database Schedule
              </span>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Upcoming Campus Activities</h2>
              <p className="text-xs text-slate-500 mt-1">Approved registrations currently active across academic blocks</p>
            </div>
            <Link
              to="/events"
              className="text-xs font-semibold text-academic-navy hover:text-academic-blue hover:underline mt-3 sm:mt-0 inline-flex items-center space-x-1"
            >
              <span>Explore all events</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {error ? (
            <div className="p-6 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-academic-error">
              <div className="flex items-center space-x-2">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{error}</span>
              </div>
              <button
                onClick={fetchUpcoming}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-100"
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
            </div>
          ) : gridEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {gridEvents.map((evt) => (
                <EventCard key={evt._id} event={evt} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl bg-slate-50">
              <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No upcoming events scheduled right now.</p>
              <p className="text-xs text-slate-500 mt-1">Approved campus events appear here automatically.</p>
            </div>
          )}
        </div>
      </section>

      {/* Active Clubs & Societies Discovery */}
      {clubs.length > 0 && (
        <section className="py-10 bg-slate-50 border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">Campus Clubs &amp; Societies</h2>
                <p className="text-xs text-slate-500 mt-0.5">Explore student-led organizations hosting events this semester</p>
              </div>
              <Link to="/events" className="text-xs font-semibold text-academic-indigo hover:underline mt-2 sm:mt-0">
                Browse Events by Club &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {clubs.map((club) => (
                <Link
                  key={club._id}
                  to={`/events?clubId=${club._id}`}
                  className="bg-white p-4 rounded-xl border border-slate-200 hover:border-academic-indigo hover:shadow-sm transition-all flex items-start gap-3.5 group"
                >
                  {club.logoUrl ? (
                    <img
                      src={club.logoUrl}
                      alt={club.name}
                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-academic-navy text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                      {club.name?.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-academic-indigo truncate">
                        {club.name}
                      </h3>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                      {club.organizationType?.replace('_', ' ')}
                      {club.department ? ` · ${club.department}` : ''}
                    </span>
                    <p className="text-xs text-slate-600 line-clamp-2 mt-1">{club.description}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Dynamic Registration Deadlines & How to Participate */}
      <section className="py-12 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Upcoming Deadlines from Database */}
            <div className="lg:col-span-5 bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 mb-4">
                <BellRing className="w-4 h-4 text-academic-blue" />
                <h3 className="text-sm font-bold text-slate-900">Upcoming Event Deadlines</h3>
              </div>

              <div className="space-y-3 text-xs text-slate-600 flex-grow">
                {loading ? (
                  <div className="space-y-2.5">
                    <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
                    <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
                  </div>
                ) : upcomingEvents.length > 0 ? (
                  upcomingEvents.slice(0, 3).map((evt) => (
                    <Link
                      key={evt._id}
                      to={`/events/${evt.slug || evt._id}`}
                      className="block p-3 rounded-lg bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-200 transition-colors"
                    >
                      <span className="font-bold text-slate-900 block mb-0.5 truncate">{evt.title}</span>
                      <p className="text-[11px] text-slate-500">
                        Venue: {evt.venueRef?.name || 'TBA'} • Register by{' '}
                        {new Date(evt.registrationDeadline).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric'
                        })}
                      </p>
                    </Link>
                  ))
                ) : (
                  <div className="text-center py-8 text-slate-400">
                    No active registration deadlines right now.
                  </div>
                )}
              </div>
            </div>

            {/* How to Participate Steps */}
            <div className="lg:col-span-7 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <div className="pb-3 border-b border-slate-100 mb-6">
                <h3 className="text-sm font-bold text-slate-900">How to Participate in Campus Events</h3>
                <p className="text-xs text-slate-500 mt-0.5">Four simple steps to verify, register, and attend</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-academic-navy text-white text-xs font-bold flex items-center justify-center mb-2">1</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Register & Verify OTP</h4>
                  <p className="text-xs text-slate-600">Create your student account and confirm email ownership with a 6-digit OTP.</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-academic-blue text-white text-xs font-bold flex items-center justify-center mb-2">2</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">One-Click Booking</h4>
                  <p className="text-xs text-slate-600">Reserve seats for open campus workshops, hackathons, and cultural events before cutoffs.</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center mb-2">3</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Instant QR Pass</h4>
                  <p className="text-xs text-slate-600">Access your HMAC-signed digital entry pass directly inside your Student Portal.</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-slate-700 text-white text-xs font-bold flex items-center justify-center mb-2">4</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Gate Check-in & Review</h4>
                  <p className="text-xs text-slate-600">Scan at the venue entrance and submit ratings and qualitative reviews after attending.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
