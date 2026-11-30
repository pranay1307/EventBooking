import React, { useEffect, useState } from 'react';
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
  QrCode
} from 'lucide-react';
import api from '../../services/api.js';
import { EventCard } from '../../components/events/EventCard.jsx';
import { SkeletonCard } from '../../components/common/SkeletonCard.jsx';

export const HomePage = () => {
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUpcoming = async () => {
      try {
        const { data } = await api.get('/events?upcoming=true&limit=3');
        setUpcomingEvents(data.data || []);
      } catch (err) {
        console.error('Failed to fetch upcoming events:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchUpcoming();
  }, []);

  const categories = [
    { name: 'Technical', icon: Code, count: 'Coding & Robotics', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    { name: 'Hackathon', icon: Sparkles, count: '24h Challenges', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    { name: 'Cultural', icon: Users, count: 'Music & Dance', color: 'bg-rose-50 text-rose-700 border-rose-200' },
    { name: 'Sports', icon: Trophy, count: 'Athletics & Games', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { name: 'Workshop', icon: BookOpen, count: 'Hands-on Labs', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { name: 'Seminar', icon: Compass, count: 'Guest Lectures', color: 'bg-purple-50 text-purple-700 border-purple-200' }
  ];

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200 py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded bg-slate-100 text-slate-700 text-xs font-semibold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-academic-blue animate-pulse"></span>
                <span>Centralized Campus Event Portal</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-academic-navy tracking-tight leading-tight">
                Discover events. <br />
                <span className="text-academic-blue">Connect with your campus.</span>
              </h1>

              <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-xl">
                The unified digital platform for technical symposiums, cultural fests, workshops, and sports tournaments across KIET Group of Institutions. Transparent proposals, venue coordination, and instant QR entry passes.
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

              {/* Quick Trust Badges */}
              <div className="pt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500 border-t border-slate-100">
                <div className="flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-academic-success" />
                  <span>Verified College Approvals</span>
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

            {/* Campus Event Feature Visual */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-md bg-white">
                <img
                  src="https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1000&q=80"
                  alt="Campus Event Audience"
                  className="w-full h-72 sm:h-80 object-cover"
                />
                <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-academic-navy block">InnoHacks & Tech Fests</span>
                    <span className="text-[11px] text-slate-500">Auditorium Block A • Over 120 Registered</span>
                  </div>
                  <Link
                    to="/events"
                    className="text-xs font-semibold text-academic-blue hover:underline inline-flex items-center space-x-1"
                  >
                    <span>Browse All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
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
                  to={`/events?category=${c.name}`}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-academic-blue hover:shadow-sm transition-all group flex flex-col items-center text-center"
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-2.5 ${c.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 group-hover:text-academic-blue">
                    {c.name}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5">{c.count}</span>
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
                Upcoming Schedule
              </span>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Featured Campus Activities</h2>
              <p className="text-xs text-slate-500 mt-1">Registrations currently active across academic blocks</p>
            </div>
            <Link
              to="/events"
              className="text-xs font-semibold text-academic-navy hover:text-academic-blue hover:underline mt-3 sm:mt-0 inline-flex items-center space-x-1"
            >
              <span>Explore all events</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : upcomingEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {upcomingEvents.map((evt) => (
                <EventCard key={evt._id} event={evt} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl bg-slate-50">
              <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No upcoming events scheduled right now.</p>
              <p className="text-xs text-slate-500 mt-1">Club leads post new schedules weekly.</p>
            </div>
          )}
        </div>
      </section>

      {/* Campus Announcements & How to Participate */}
      <section className="py-12 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Announcements Box */}
            <div className="lg:col-span-5 bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 mb-4">
                <BellRing className="w-4 h-4 text-academic-blue" />
                <h3 className="text-sm font-bold text-slate-900">Campus Notices & Updates</h3>
              </div>

              <div className="space-y-4 text-xs text-slate-600 flex-grow">
                <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-100">
                  <span className="font-bold text-slate-900 block mb-0.5">Auditorium Block A Maintenance</span>
                  <p>Upgrades to acoustic sound systems scheduled for Dec 1st. Audio block bookings resume on Dec 4th.</p>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="font-bold text-slate-900 block mb-0.5">Annual Cultural Fest Registrations</span>
                  <p>Inter-department team entries for Stage Drama and Battle of Bands open next Monday.</p>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="font-bold text-slate-900 block mb-0.5">Mandatory QR Pass Check-in</span>
                  <p>All attendees must present the digital QR ticket pass from their student dashboard at the venue gate.</p>
                </div>
              </div>
            </div>

            {/* How to Participate Steps */}
            <div className="lg:col-span-7 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <div className="pb-3 border-b border-slate-100 mb-6">
                <h3 className="text-sm font-bold text-slate-900">How to Participate in Campus Events</h3>
                <p className="text-xs text-slate-500 mt-0.5">Four simple steps to register and attend</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-academic-navy text-white text-xs font-bold flex items-center justify-center mb-2">1</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Discover & Filter</h4>
                  <p className="text-xs text-slate-600">Browse hackathons, technical seminars, and sports tournaments across college departments.</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-academic-blue text-white text-xs font-bold flex items-center justify-center mb-2">2</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">One-Click Booking</h4>
                  <p className="text-xs text-slate-600">Sign in with your verified college email to reserve available seats before registration deadlines.</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center mb-2">3</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Instant QR Pass</h4>
                  <p className="text-xs text-slate-600">Access your tamper-proof digital entry pass directly on mobile screens or print for check-in.</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-slate-700 text-white text-xs font-bold flex items-center justify-center mb-2">4</span>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Gate Check-in & Review</h4>
                  <p className="text-xs text-slate-600">Scan at the venue entrance in under 1 second. Share ratings and qualitative reviews after the event.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
