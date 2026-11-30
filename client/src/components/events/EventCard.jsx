import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Users, ArrowRight } from 'lucide-react';
import { Badge } from '../common/Badge.jsx';

export const EventCard = ({ event }) => {
  const startDate = event.startDate ? new Date(event.startDate) : null;
  const seatsLeft = Math.max(0, (event.maxCapacity || 0) - (event.registeredCount || 0));
  const isPast = event.endDate && new Date(event.endDate) < new Date();

  const formattedDate = startDate
    ? startDate.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    : 'Date TBD';

  const formattedTime = startDate
    ? startDate.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col h-full group">
      {/* Event Banner */}
      <div className="relative h-44 bg-slate-100 overflow-hidden">
        <img
          src={event.bannerUrl || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=80'}
          alt={event.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={(e) => {
            e.target.src = 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=800&q=80';
          }}
        />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge variant="primary">{event.category}</Badge>
          {isPast ? (
            <Badge variant="default">Completed</Badge>
          ) : seatsLeft === 0 ? (
            <Badge variant="danger">Full</Badge>
          ) : (
            <Badge variant="success">{seatsLeft} spots left</Badge>
          )}
        </div>
      </div>

      {/* Event Details */}
      <div className="p-5 flex flex-col flex-grow">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
          {event.department || 'Campus Club'}
        </div>

        <h3 className="text-base font-bold text-slate-900 group-hover:text-academic-blue transition-colors line-clamp-1 mb-2">
          {event.title}
        </h3>

        <p className="text-xs text-slate-600 line-clamp-2 mb-4 flex-grow">
          {event.description}
        </p>

        <div className="space-y-1.5 text-xs text-slate-600 pt-3 border-t border-slate-100 mb-4">
          <div className="flex items-center space-x-2">
            <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span>{formattedDate} {formattedTime && `at ${formattedTime}`}</span>
          </div>

          <div className="flex items-center space-x-2">
            <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="line-clamp-1">{event.venueRef?.name || 'Campus Venue'}</span>
          </div>

          <div className="flex items-center space-x-2">
            <Users className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span>{event.registeredCount || 0} / {event.maxCapacity} registered</span>
          </div>
        </div>

        <Link
          to={`/events/${event.slug || event._id}`}
          className="inline-flex items-center justify-between w-full px-3.5 py-2 rounded-lg bg-slate-50 hover:bg-academic-navy hover:text-white text-slate-700 text-xs font-semibold transition-colors border border-slate-200"
        >
          <span>View Details & Register</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
};
