import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Shield, Mail, Phone, ExternalLink } from 'lucide-react';

export const Footer = () => {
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
              <span className="text-base font-bold text-white tracking-tight">EventNext</span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              Centralized Campus Event Management Platform for KIET Group of Institutions. Streamlining event scheduling, proposals, digital ticketing, and attendance.
            </p>
            <p className="text-[11px] text-slate-500 italic">
              Configurable demonstration deployment. Not an official administrative college system.
            </p>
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
              <li>
                <Link to="/events?category=Hackathon" className="text-slate-400 hover:text-white transition-colors">
                  Hackathons & Competitions
                </Link>
              </li>
              <li>
                <Link to="/events?category=Workshop" className="text-slate-400 hover:text-white transition-colors">
                  Technical Workshops
                </Link>
              </li>
              <li>
                <Link to="/events?category=Cultural" className="text-slate-400 hover:text-white transition-colors">
                  Cultural Society Fests
                </Link>
              </li>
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
                  Verify Student Email
                </Link>
              </li>
            </ul>
          </div>

          {/* Campus Support */}
          <div>
            <h4 className="text-white font-semibold uppercase tracking-wider text-[11px] mb-3">Campus Office</h4>
            <ul className="space-y-2 text-slate-400">
              <li>Dean of Student Welfare (DSW)</li>
              <li>KIET Group of Institutions</li>
              <li>Delhi-NCR, Meerut Road, Ghaziabad</li>
              <li className="pt-1 text-slate-400 flex items-center space-x-1.5">
                <Mail className="w-3.5 h-3.5" />
                <span>support.eventnext@kiet.edu</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-slate-500 text-[11px] gap-2">
          <div>
            &copy; {new Date().getFullYear()} EventNext Platform. Built for SDE-1 Engineering Portfolio & MCA Project.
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
