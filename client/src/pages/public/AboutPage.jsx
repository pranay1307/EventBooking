import React from 'react';
import { Calendar, Shield, Users, QrCode } from 'lucide-react';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

export const AboutPage = () => {
  const { campusConfig } = useCampusConfig();

  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded bg-blue-50 text-academic-blue text-xs font-semibold">
            <span>{campusConfig.campusName}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-academic-navy tracking-tight">
            About the EventNest Platform
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            EventNest is a centralized campus event management and digital ticketing platform engineered for academic environments. Built to eliminate fragmented communication, venue double-bookings, and attendance bottlenecks, EventNest unites students, club organizers, and administrators under one verifiable system.
          </p>
          {campusConfig.branding?.disclaimer && (
            <p className="text-xs text-slate-500 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
              {campusConfig.branding.disclaimer}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Shield className="w-4 h-4 text-academic-blue" />
              <span>Multi-Tier Governance</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Strict role-based access control separating Student self-registration with 6-digit email OTP verification from Admin-elevated Organizer privileges.
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-academic-blue" />
              <span>Collision-Free Scheduling</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Interval overlap detection combined with Optimistic Concurrency Control on campus venues prevents overlapping hall bookings.
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <QrCode className="w-4 h-4 text-academic-blue" />
              <span>HMAC Signed QR Tickets</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Cryptographically signed scannable passes verified via in-browser cameras with atomic single-use duplicate entry detection.
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Users className="w-4 h-4 text-academic-blue" />
              <span>ACID Registration Engine</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              MongoDB replica-set transactions protect seat capacity against concurrent registrations and preserve count integrity during cancellations.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
