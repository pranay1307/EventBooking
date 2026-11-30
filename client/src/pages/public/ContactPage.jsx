import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

export const ContactPage = () => {
  const { campusConfig } = useCampusConfig();

  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div>
            <h1 className="text-2xl font-black text-academic-navy tracking-tight mb-2">
              Campus Event Coordination Office
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              For event proposal inquiries, auditorium reservations, or digital ticketing support for {campusConfig.campusName}, reach out to the configured coordination desk below.
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100 text-xs text-slate-700">
            <div className="flex items-start space-x-3">
              <MapPin className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
              <div>
                <strong className="block text-slate-900">Office Location</strong>
                <span>
                  {campusConfig.contactInfo?.officeName} — {campusConfig.contactInfo?.officeLocation || campusConfig.campusName}
                  {campusConfig.locationLabel ? `, ${campusConfig.locationLabel}` : ''}
                </span>
              </div>
            </div>

            {campusConfig.contactInfo?.supportEmail && (
              <div className="flex items-start space-x-3">
                <Mail className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-slate-900">Coordination Email</strong>
                  <span>{campusConfig.contactInfo.supportEmail}</span>
                </div>
              </div>
            )}

            {campusConfig.contactInfo?.helpline && (
              <div className="flex items-start space-x-3">
                <Phone className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-slate-900">Helpline</strong>
                  <span>{campusConfig.contactInfo.helpline}</span>
                </div>
              </div>
            )}
          </div>

          {campusConfig.branding?.disclaimer && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 italic">
              {campusConfig.branding.disclaimer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
