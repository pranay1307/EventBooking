import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Mail } from 'lucide-react';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

export const Footer = () => {
  const { campusConfig } = useCampusConfig();

  return (
    <footer className="bg-academic-navy text-slate-300 border-t border-slate-800 text-xs mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Info */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded bg-academic-blue flex items-center justify-center text-white">
                <Calendar className="w-4 h-4 text-white" />
              </div>
              <span className="text-base font-bold text-white tracking-tight">EventNest</span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              {campusConfig.campusTagline} for {campusConfig.campusName}. Streamlining proposals, venue coordination, digital ticketing, and attendance.
            </p>
            {campusConfig.branding?.disclaimer && (
              <p className="text-[11px] text-slate-500 italic">{campusConfig.branding.disclaimer}</p>
            )}
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-semibold uppercase tracking-wider text-[11px] mb-3">Campus Links</h4>
            <ul className="space-y-2">
              <li>
                <Link to="/events" className="text-slate-400 hover:text-white transition-colors">
                  Explore Events Directory
                </Link>
              </li>
              {(campusConfig.eventCategories || ['Hackathon', 'Workshop', 'Cultural']).slice(0, 3).map((cat) => (
                <li key={cat}>
                  <Link to={`/events?category=${encodeURIComponent(cat)}`} className="text-slate-400 hover:text-white transition-colors">
                    {cat} Events
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* User Portals */}
          <div>
            <h4 className="text-white font-semibold uppercase tracking-wider text-[11px] mb-3">User Portals</h4>
            <ul className="space-y-2">
              <li>
                <Link to="/student/dashboard" className="text-slate-400 hover:text-white transition-colors">
                  Student Portal & Passes
                </Link>
              </li>
              <li>
                <Link to="/organizer/dashboard" className="text-slate-400 hover:text-white transition-colors">
                  Club Organizer Hub
                </Link>
              </li>
              <li>
                <Link to="/admin/dashboard" className="text-slate-400 hover:text-white transition-colors">
                  College Administration Desk
                </Link>
              </li>
              <li>
                <Link to="/verify-email" className="text-slate-400 hover:text-white transition-colors">
                  Verify Student Email (OTP)
                </Link>
              </li>
            </ul>
          </div>

          {/* Campus Support */}
          <div>
            <h4 className="text-white font-semibold uppercase tracking-wider text-[11px] mb-3">Campus Office</h4>
            <ul className="space-y-2 text-slate-400">
              <li>{campusConfig.contactInfo?.officeName || 'Student Welfare Office'}</li>
              <li>{campusConfig.campusName}</li>
              {campusConfig.locationLabel && <li>{campusConfig.locationLabel}</li>}
              {campusConfig.contactInfo?.supportEmail && (
                <li className="pt-1 text-slate-400 flex items-center space-x-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{campusConfig.contactInfo.supportEmail}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-slate-500 text-[11px] gap-2">
          <div>
            &copy; {new Date().getFullYear()} EventNest Platform — {campusConfig.campusName}.
          </div>
          <div className="flex space-x-4">
            <Link to="/about" className="hover:text-slate-400">About Platform</Link>
            <Link to="/contact" className="hover:text-slate-400">Support & Contact</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
