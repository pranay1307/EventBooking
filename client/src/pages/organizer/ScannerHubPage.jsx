import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, Calendar, MapPin, ArrowRight } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const ScannerHubPage = () => {
  const { user, capabilities } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAssignedEvents = async () => {
      setLoading(true);
      try {
        const { data } = await api.get('/events?upcoming=true&limit=50');
        const allUpcoming = data.data || [];

        if (user?.role === 'Admin') {
          setEvents(allUpcoming);
          return;
        }

        const assignedIds = new Set((capabilities?.eventAssignments || []).map((a) => String(a.eventId)));
        const membershipClubAll = new Set(capabilities?.headedClubIds || []);
        (capabilities?.clubMemberships || []).forEach((m) => {
          if (Array.isArray(m.assignedEvents) && m.assignedEvents.length > 0) {
            m.assignedEvents.forEach((id) => assignedIds.add(String(id)));
          } else if (m.role === 'ORGANIZER' || m.role === 'CLUB_HEAD') {
            membershipClubAll.add(String(m.clubId));
          }
        });

        const authorized = allUpcoming.filter((evt) => {
          const cid = evt.clubRef?._id || evt.clubRef;
          const orgId = evt.organizerRef?._id || evt.organizerRef;
          return (
            String(orgId) === String(user?._id) ||
            assignedIds.has(String(evt._id)) ||
            (cid && membershipClubAll.has(String(cid)))
          );
        });

        setEvents(authorized);
      } catch (err) {
        console.error('Failed to load scanner events:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAssignedEvents();
  }, [user, capabilities]);

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
          <QrCode className="w-6 h-6 text-academic-indigo" />
          Gate Check-in & QR Scanner
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Select an authorized event below to scan student QR passes or record manual roll-number check-ins.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : events.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((evt) => (
            <div key={evt._id} className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Badge variant="navy">{evt.category}</Badge>
                  <Badge variant="success">{evt.status}</Badge>
                </div>
                <h2 className="text-sm font-bold text-slate-900">{evt.title}</h2>
                <div className="mt-2 space-y-1 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{new Date(evt.startDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{evt.venueRef?.name || 'Campus Venue'}</span>
                  </div>
                </div>
              </div>

              <Link
                to={`/organizer/events/${evt._id}/scanner`}
                className="inline-flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg bg-academic-navy hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                <QrCode className="w-4 h-4" />
                <span>Open Gate Scanner</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={QrCode}
          title="No active scanner assignments"
          description="You do not have active attendance volunteer assignments for any upcoming approved events."
        />
      )}
    </div>
  );
};
