import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';

export const ContactPage = () => {
  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div>
            <h1 className="text-2xl font-black text-academic-navy tracking-tight mb-2">
              Campus Event Coordination Office
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              For event proposal inquiries, auditorium reservations, or digital ticketing support across the campus, contact the designated administrative coordinators below.
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100 text-xs text-slate-700">
            <div className="flex items-start space-x-3">
              <MapPin className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
              <div>
                <strong className="block text-slate-900">Office Location</strong>
                <span>Dean of Student Welfare (DSW), Block A Administrative Wing, KIET Group of Institutions, Delhi-NCR, Ghaziabad.</span>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <Mail className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
              <div>
                <strong className="block text-slate-900">Official Inquiries</strong>
                <span>support.eventnext@kiet.edu • dsw.office@kiet.edu</span>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <Phone className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
              <div>
                <strong className="block text-slate-900">Helpline</strong>
                <span>+91 (0120) 2675314 / 315</span>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 italic">
            Note: This interface represents a demonstration deployment for MCA engineering portfolio purposes. All contact details and venues are configured demonstration data.
          </div>
        </div>
      </div>
    </div>
  );
};
