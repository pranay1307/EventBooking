import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Users, ArrowRight } from 'lucide-react';
import { Badge } from '../common/Badge.jsx';

export const CATEGORY_FALLBACK_IMAGES = {
  Technical: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=900&q=80',
  Hackathon: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=900&q=80',
  Cultural: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=900&q=80',
  Sports: 'https://images.unsplash.com/photo-1531415074868-036b1c57e3ce?auto=format&fit=crop&w=900&q=80',
  Workshop: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=900&q=80',
  Seminar: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=900&q=80'
};

export const getEventBannerImage = (event) => {
  if (event?.posterUrl && event.posterUrl.trim()) return event.posterUrl;
  if (event?.bannerUrl && event.bannerUrl.trim()) return event.bannerUrl;
  return CATEGORY_FALLBACK_IMAGES[event?.category] || CATEGORY_FALLBACK_IMAGES.Seminar;
};

export const EventCard = ({ event }) => {
  const now = new Date();
  const startDate = event.startDate ? new Date(event.startDate) : null;
  const endDate = event.endDate ? new Date(event.endDate) : null;
  const deadline = event.registrationDeadline ? new Date(event.registrationDeadline) : null;
  const seatsLeft = Math.max(0, (event.maxCapacity || 0) - (event.registeredCount || 0));

  const isCancelled = event.status === 'CANCELLED';
  const isCompleted = event.status === 'COMPLETED' || (endDate && endDate < now);
  const isOngoing = !isCancelled && !isCompleted && (event.status === 'ONGOING' || (startDate && startDate <= now && (!endDate || endDate >= now)));
  const isDeadlinePassed = !isCancelled && !isCompleted && deadline && now > deadline;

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

  const fallbackImg = CATEGORY_FALLBACK_IMAGES[event.category] || CATEGORY_FALLBACK_IMAGES.Seminar;

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col h-full group">
      {/* Event Banner */}
      <div className="relative h-44 bg-slate-100 overflow-hidden">
        <img
          src={getEventBannerImage(event)}
          alt={event.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={(e) => {
            if (e.target.src !== fallbackImg) {
              e.target.src = fallbackImg;
            }
          }}
        />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge variant="primary">{event.category}</Badge>
          {isCancelled ? (
            <Badge variant="danger">Cancelled</Badge>
          ) : isCompleted ? (
            <Badge variant="default">Completed</Badge>
          ) : isOngoing ? (
            <Badge variant="warning">Ongoing</Badge>
          ) : isDeadlinePassed ? (
            <Badge variant="default">Registration Closed</Badge>
          ) : seatsLeft === 0 ? (
            <Badge variant="danger">Event Full</Badge>
          ) : (
            <Badge variant="success">{seatsLeft} spots left</Badge>
          )}
        </div>
      </div>

      {/* Event Details */}
      <div className="p-5 flex flex-col flex-grow">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 tracking-wide mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {event.clubRef?.logoUrl && (
              <img
                src={event.clubRef.logoUrl}
                alt={event.clubRef.name}
                className="w-4 h-4 rounded object-cover flex-shrink-0 border border-slate-200"
              />
            )}
            <span className="truncate">{event.clubRef?.name || event.department || 'Campus Activity'}</span>
          </div>
          {event.clubRef && (
            <span className="text-[9px] font-bold text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 flex-shrink-0">
              {event.clubRef.organizationType?.replace('_', ' ') || 'CLUB'}
            </span>
          )}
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
