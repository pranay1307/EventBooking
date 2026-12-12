import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, PlusCircle, Users, QrCode, Send, BarChart2, Edit2 } from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Modal } from '../../components/common/Modal.jsx';

export const ManageEventsPage = () => {
  const [events, setEvents] = useState([]);
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Announcement modal
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [announcementData, setAnnouncementData] = useState({ title: '', message: '' });
  const [announcementHistory, setAnnouncementHistory] = useState([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState('');

  // Analytics & Feedback modal
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [eventReviews, setEventReviews] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const fetchEvents = async (scope = scopeFilter) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/events/my-events?scope=${scope}`);
      setEvents(data.data || []);
    } catch (err) {
      console.error('Failed to load events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents(scopeFilter);
  }, [scopeFilter]);

  const handleSubmitDraft = async (eventId) => {
    if (!window.confirm('Submit this draft proposal for College Admin review?')) return;
    setActionLoading(true);
    try {
      await api.patch(`/events/${eventId}/submit`);
      setFeedbackBanner('Draft proposal submitted for Admin approval.');
      await fetchEvents();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit draft.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelEvent = async (eventId) => {
    if (!window.confirm('Are you sure you want to cancel this event? Registered attendees will be notified.')) return;
    setActionLoading(true);
    try {
      await api.delete(`/events/${eventId}`);
      setFeedbackBanner('Event cancelled and attendees notified.');
      await fetchEvents();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel event.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenAnnouncements = async (evt) => {
    setSelectedEvent(evt);
    setAnnouncementModalOpen(true);
    setLoadingAnnouncements(true);
    try {
      const { data } = await api.get(`/events/${evt._id}/announcements`);
      setAnnouncementHistory(data.data?.announcements || []);
    } catch {
      setAnnouncementHistory([]);
    } finally {
      setLoadingAnnouncements(false);
    }
  };

  const handleSendAnnouncement = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setActionLoading(true);
    try {
      const { data } = await api.post(`/events/${selectedEvent._id}/announcements`, announcementData);
      setFeedbackBanner(data.message || 'Announcement dispatched.');
      setAnnouncementData({ title: '', message: '' });
      const histRes = await api.get(`/events/${selectedEvent._id}/announcements`);
      setAnnouncementHistory(histRes.data?.data?.announcements || []);
    } catch (err) {
      setFeedbackBanner(err.response?.data?.message || 'Failed to broadcast announcement.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleViewAnalytics = async (evt) => {
    setSelectedEvent(evt);
    setAnalyticsModalOpen(true);
    setLoadingAnalytics(true);
    setAnalyticsData(null);
    setEventReviews(null);
    try {
      const [analyticsRes, fbRes] = await Promise.all([
        api.get(`/events/${evt._id}/analytics`),
        api.get(`/feedback/events/${evt._id}`)
      ]);
      setAnalyticsData(analyticsRes.data.data);
      setEventReviews(fbRes.data.data);
    } catch {
      setAnalyticsData(null);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Manage Campus Events</h1>
          <p className="text-xs text-slate-500 mt-1">
            Edit drafts, revise rejected proposals, view attendee rosters, scan passes, and review turnout analytics.
          </p>
        </div>

        <Link
          to="/organizer/events/new"
          className="px-4 py-2 bg-academic-navy hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors inline-flex items-center space-x-1.5"
        >
          <PlusCircle className="w-4 h-4" />
          <span>New Proposal</span>
        </Link>
      </div>

      {feedbackBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex justify-between items-center">
          <span>{feedbackBanner}</span>
          <button onClick={() => setFeedbackBanner('')} className="font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Event Context / Lifecycle Scope Filters (QA-022) */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ALL', label: 'All Accessible' },
          { id: 'MY', label: 'My Events' },
          { id: 'CLUB', label: 'Club Events' },
          { id: 'ASSIGNED', label: 'Assigned Events' },
          { id: 'HISTORICAL', label: 'Historical Events' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setScopeFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              scopeFilter === tab.id
                ? 'bg-academic-navy text-white border-academic-navy'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-slate-500">Loading events...</div>
      ) : events.length > 0 ? (
        <div className="space-y-4">
          {events.map((evt) => {
            const effStatus = evt.effectiveStatus || evt.status;
            const isDraft = effStatus === 'DRAFT';
            const isPending = effStatus === 'PENDING_APPROVAL';
            const isApproved = ['APPROVED', 'ONGOING', 'COMPLETED'].includes(effStatus);
            const isCompleted = effStatus === 'COMPLETED';
            const isRejected = effStatus === 'REJECTED';

            return (
              <div
                key={evt._id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center space-x-2 mb-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        {evt.category} • {evt.department}
                      </span>
                      <Badge
                        variant={
                          isCompleted ? 'default' : isApproved ? 'success' : isPending ? 'warning' : isRejected ? 'danger' : 'default'
                        }
                      >
                        {effStatus.replace('_', ' ')}
                      </Badge>
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{evt.title}</h2>
                  </div>

                  <div className="text-xs text-slate-500">
                    {new Date(evt.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })} • {evt.venueRef?.name}
                  </div>
                </div>

                {isRejected && evt.rejectionRemarks && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-academic-error">
                    <strong>Admin Feedback:</strong> {evt.rejectionRemarks}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Event Capacity</span>
                    <span className="font-semibold text-slate-800">{evt.maxCapacity} Seats</span>
                    {evt.venueRef?.capacity && (
                      <span className="text-[10px] text-slate-400 block">Venue Max: {evt.venueRef.capacity}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Registered Count</span>
                    <span className="font-semibold text-slate-800">
                      {evt.registeredCount || 0} {(evt.registeredCount || 0) === 1 ? 'Student' : 'Students'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Faculty Lead</span>
                    <span className="font-semibold text-slate-800">{evt.facultyCoordinatorName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Registration Cutoff</span>
                    <span className="font-semibold text-slate-800">
                      {new Date(evt.registrationDeadline).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                </div>

                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {isApproved && (
                      <>
                        <Link
                          to={`/organizer/events/${evt._id}/roster`}
                          className="px-3 py-1.5 rounded-lg bg-blue-50 text-academic-blue font-semibold hover:bg-blue-100 border border-blue-200 inline-flex items-center space-x-1"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Roster &amp; CSV</span>
                        </Link>

                        <Link
                          to={`/organizer/events/${evt._id}/scanner`}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 text-academic-success font-semibold hover:bg-emerald-100 border border-emerald-200 inline-flex items-center space-x-1"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Gate Scanner</span>
                        </Link>

                        <button
                          onClick={() => handleOpenAnnouncements(evt)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 inline-flex items-center space-x-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Announce</span>
                        </button>

                        <Link
                          to={`/organizer/events/${evt._id}/edit`}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 inline-flex items-center space-x-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Media</span>
                        </Link>

                        <button
                          onClick={() => handleViewAnalytics(evt)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 inline-flex items-center space-x-1"
                        >
                          <BarChart2 className="w-3.5 h-3.5" />
                          <span>Analytics</span>
                        </button>
                      </>
                    )}

                    {(isDraft || isPending) && (
                      <Link
                        to={`/organizer/events/${evt._id}/edit`}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 inline-flex items-center space-x-1"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit Proposal</span>
                      </Link>
                    )}

                    {isDraft && (
                      <button
                        onClick={() => handleSubmitDraft(evt._id)}
                        disabled={actionLoading}
                        className="px-3 py-1.5 rounded-lg bg-academic-navy text-white font-semibold hover:bg-slate-800"
                      >
                        Submit Proposal
                      </button>
                    )}

                    {isRejected && (
                      <Link
                        to={`/organizer/events/${evt._id}/edit`}
                        className="px-3 py-1.5 rounded-lg bg-academic-blue text-white font-semibold hover:bg-blue-700 inline-flex items-center space-x-1"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Revise &amp; Resubmit</span>
                      </Link>
                    )}
                  </div>

                  <div>
                    {effStatus !== 'CANCELLED' && !isCompleted && (
                      <button
                        onClick={() => handleCancelEvent(evt._id)}
                        className="text-academic-error hover:underline font-semibold"
                      >
                        Cancel Event
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Calendar}
          title="No events created yet"
          description="Create your first proposal to start organizing campus activities."
          action={
            <Link
              to="/organizer/events/new"
              className="px-4 py-2 bg-academic-navy text-white text-xs font-semibold rounded-lg"
            >
              Create Proposal
            </Link>
          }
        />
      )}

      {/* Broadcast Announcement Modal */}
      <Modal
        isOpen={announcementModalOpen}
        onClose={() => setAnnouncementModalOpen(false)}
        title={`Broadcast Announcement: ${selectedEvent?.title}`}
      >
        <form onSubmit={handleSendAnnouncement} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Announcement Heading *</label>
            <input
              type="text"
              required
              value={announcementData.title}
              onChange={(e) => setAnnouncementData({ ...announcementData, title: e.target.value })}
              placeholder="e.g. Venue Room Update or Schedule Adjustment"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Message Body *</label>
            <textarea
              required
              rows={4}
              value={announcementData.message}
              onChange={(e) => setAnnouncementData({ ...announcementData, message: e.target.value })}
              placeholder="Enter message to dispatch directly to all registered students..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
            />
          </div>

          <div className="pt-2 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setAnnouncementModalOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-1.5 rounded-lg bg-academic-navy text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {actionLoading ? 'Dispatching...' : 'Send Announcement'}
            </button>
          </div>

          {/* Announcement History (GC-013) */}
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <h4 className="font-bold text-slate-800 text-xs">Previous Announcements ({announcementHistory.length})</h4>
            {loadingAnnouncements ? (
              <p className="text-slate-400">Loading history...</p>
            ) : announcementHistory.length === 0 ? (
              <p className="text-slate-400 italic">No announcements sent for this event yet.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-2">
                {announcementHistory.map((ann, idx) => (
                  <div key={ann._id || idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{ann.title}</span>
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                        {ann.recipientCount} delivered
                      </span>
                    </div>
                    <p className="text-slate-600 mt-1">{ann.message}</p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {new Date(ann.sentAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Turnout Analytics & Feedback Modal */}
      <Modal
        isOpen={analyticsModalOpen}
        onClose={() => setAnalyticsModalOpen(false)}
        title={`Event Analytics & Feedback: ${selectedEvent?.title}`}
      >
        {loadingAnalytics ? (
          <div className="py-8 text-center text-xs text-slate-500">Calculating event metrics...</div>
        ) : analyticsData ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-center">
                <span className="text-slate-500 block">Eligible</span>
                <strong className="text-lg text-academic-navy">{analyticsData.eligibleRegistrations ?? analyticsData.registeredCount}</strong>
              </div>
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-center">
                <span className="text-emerald-700 block">Attended</span>
                <strong className="text-lg text-emerald-800">{analyticsData.attendedCount}</strong>
              </div>
              <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 text-center">
                <span className="text-academic-blue block">Attendance Rate</span>
                <strong className="text-lg text-academic-navy">{analyticsData.attendanceRate ?? analyticsData.turnoutPercentage}%</strong>
              </div>
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-center">
                <span className="text-amber-800 block">Avg Rating</span>
                <strong className="text-lg text-amber-900">
                  {analyticsData.averageRating || 0} ({analyticsData.totalFeedback || 0})
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div><span className="text-slate-500">Capacity:</span> <strong>{analyticsData.maxCapacity}</strong></div>
              <div><span className="text-slate-500">Available:</span> <strong>{analyticsData.remainingSeats}</strong></div>
              <div><span className="text-slate-500">Cancelled:</span> <strong>{analyticsData.cancelledCount || 0}</strong></div>
            </div>

            {eventReviews?.reviews?.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <h4 className="font-bold text-slate-800">Attendee Feedback ({eventReviews.totalReviews})</h4>
                <div className="max-h-40 overflow-y-auto space-y-2">
                  {eventReviews.reviews.map((rev) => (
                    <div key={rev.id} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>{rev.author} ({rev.department})</span>
                        <span className="text-amber-600">{rev.rating} / 5</span>
                      </div>
                      {rev.comment && <p className="text-slate-600 mt-1">{rev.comment}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="font-bold text-slate-800 mb-2">Department Participation Breakdown</h4>
              {analyticsData.departmentBreakdown?.length > 0 ? (
                <div className="space-y-2">
                  {analyticsData.departmentBreakdown.map((dept) => (
                    <div key={dept.department} className="flex justify-between items-center p-2 bg-slate-50 rounded border border-slate-100">
                      <span className="font-semibold text-slate-800">{dept.department}</span>
                      <span className="text-slate-600 font-mono">
                        {dept.attendedCount} attended / {dept.count} registered
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 italic">No participant records yet.</p>
              )}
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-xs text-academic-error">Unable to load turnout analytics.</div>
        )}
      </Modal>
    </div>
  );
};
