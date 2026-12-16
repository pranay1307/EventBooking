import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, PlusCircle, Users, QrCode, Send, BarChart2, Edit2, FileEdit } from 'lucide-react';
import api from '../../services/api.js';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { useToast } from '../../components/common/Toast.jsx';
import { EligibilityCriteriaEditor } from '../../components/events/EligibilityCriteriaEditor.jsx';
import { DateTimePicker } from '../../components/common/DateTimePicker.jsx';

const toLocalDatetimeInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
};

export const ManageEventsPage = () => {
  const { campusConfig } = useCampusConfig();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [venues, setVenues] = useState([]);
  const rawScope = searchParams.get('scope') || 'ALL';
  const scopeFilter = ['ALL', 'MY', 'CLUB', 'ASSIGNED', 'HISTORICAL'].includes(rawScope) ? rawScope : 'ALL';
  const setScopeFilter = (nextScope) => {
    const next = new URLSearchParams(searchParams);
    if (!nextScope || nextScope === 'ALL') next.delete('scope');
    else next.set('scope', nextScope);
    setSearchParams(next, { replace: true });
  };
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Amendment modal (QA-033)
  const [amendmentModalOpen, setAmendmentModalOpen] = useState(false);
  const [amendmentHistoryModalEvent, setAmendmentHistoryModalEvent] = useState(null);
  const [amendmentEvent, setAmendmentEvent] = useState(null);
  const [amendmentForm, setAmendmentForm] = useState({
    title: '',
    description: '',
    venueRef: '',
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    maxCapacity: '',
    eligibility: '',
    eligibilityCriteria: { allowedCourses: [], allowedDepartments: [], allowedYears: [] },
    facultyCoordinatorName: '',
    facultyCoordinatorPhone: ''
  });
  const [amendmentError, setAmendmentError] = useState('');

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
      const failedEmails = data?.emailSummary?.failed || 0;
      if (failedEmails > 0) {
        showToast(
          `Announcement sent in-app, but ${failedEmails} email(s) failed to deliver.`,
          'warning'
        );
      } else {
        showToast('Announcement sent successfully. Participants have been notified.', 'success');
      }
      setAnnouncementData({ title: '', message: '' });
      const histRes = await api.get(`/events/${selectedEvent._id}/announcements`);
      setAnnouncementHistory(histRes.data?.data?.announcements || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to broadcast announcement.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenAmendmentModal = async (evt) => {
    setAmendmentEvent(evt);
    setAmendmentError('');
    setAmendmentForm({
      title: evt.title || '',
      description: evt.description || '',
      venueRef: evt.venueRef?._id || evt.venueRef || '',
      startDate: toLocalDatetimeInput(evt.startDate),
      endDate: toLocalDatetimeInput(evt.endDate),
      registrationDeadline: toLocalDatetimeInput(evt.registrationDeadline),
      maxCapacity: evt.maxCapacity || '',
      eligibility: evt.eligibility || '',
      eligibilityCriteria: {
        allowedCourses: Array.isArray(evt.eligibilityCriteria?.allowedCourses) ? evt.eligibilityCriteria.allowedCourses : [],
        allowedDepartments: Array.isArray(evt.eligibilityCriteria?.allowedDepartments) ? evt.eligibilityCriteria.allowedDepartments : [],
        allowedYears: Array.isArray(evt.eligibilityCriteria?.allowedYears) ? evt.eligibilityCriteria.allowedYears : []
      },
      facultyCoordinatorName: evt.facultyCoordinatorName || '',
      facultyCoordinatorPhone: evt.facultyCoordinatorPhone || ''
    });
    setAmendmentModalOpen(true);
    if (venues.length === 0) {
      try {
        const { data } = await api.get('/venues');
        setVenues((data.data || []).filter((v) => v.isAvailable !== false));
      } catch {
        // Non-blocking
      }
    }
  };

  const handleSubmitAmendment = async (e) => {
    e.preventDefault();
    if (!amendmentEvent) return;
    setActionLoading(true);
    setAmendmentError('');
    try {
      const payload = {
        title: amendmentForm.title.trim(),
        description: amendmentForm.description.trim(),
        venueRef: amendmentForm.venueRef || undefined,
        startDate: amendmentForm.startDate ? new Date(amendmentForm.startDate).toISOString() : undefined,
        endDate: amendmentForm.endDate ? new Date(amendmentForm.endDate).toISOString() : undefined,
        registrationDeadline: amendmentForm.registrationDeadline
          ? new Date(amendmentForm.registrationDeadline).toISOString()
          : undefined,
        maxCapacity: Number(amendmentForm.maxCapacity),
        eligibility: amendmentForm.eligibility.trim(),
        eligibilityCriteria: amendmentForm.eligibilityCriteria,
        facultyCoordinatorName: amendmentForm.facultyCoordinatorName.trim(),
        facultyCoordinatorPhone: amendmentForm.facultyCoordinatorPhone.trim()
      };
      const { data } = await api.post(`/events/${amendmentEvent._id}/amendment`, payload);
      setFeedbackBanner(data.message || 'Amendment submitted for administrative review.');
      setAmendmentModalOpen(false);
      await fetchEvents(scopeFilter);
    } catch (err) {
      setAmendmentError(err.response?.data?.message || 'Failed to submit amendment request.');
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

                {evt.pendingAmendment?.status === 'PENDING' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center justify-between gap-2">
                    <span>
                      <strong>Amendment Pending Review:</strong> Submitted changes are awaiting Admin approval. Your original published event remains active.
                    </span>
                  </div>
                )}

                {evt.pendingAmendment?.status === 'REJECTED' && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    <strong>Last Amendment Rejected:</strong>{' '}
                    {evt.pendingAmendment.adminRemarks || 'No remarks provided.'}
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
                  {evt.facultyCoordinatorName && (
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Faculty Coordinator</span>
                      <span className="font-semibold text-slate-800">{evt.facultyCoordinatorName}</span>
                    </div>
                  )}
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

                        {effStatus === 'APPROVED' && evt.pendingAmendment?.status !== 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleOpenAmendmentModal(evt)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold hover:bg-indigo-100 inline-flex items-center space-x-1"
                          >
                            <FileEdit className="w-3.5 h-3.5" />
                            <span>Request Amendment</span>
                          </button>
                        )}

                        {((evt.amendmentHistory?.length > 0) || evt.pendingAmendment?.status === 'REJECTED') && (
                          <button
                            type="button"
                            onClick={() => setAmendmentHistoryModalEvent(evt)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 inline-flex items-center space-x-1"
                          >
                            <span>Amendment History ({evt.amendmentHistory?.length || 1})</span>
                          </button>
                        )}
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

                  <div className="pt-2 sm:pt-0 sm:pl-3 sm:border-l border-slate-200 flex-shrink-0">
                    {effStatus !== 'CANCELLED' && !isCompleted && (
                      <button
                        onClick={() => handleCancelEvent(evt._id)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 text-academic-error border border-red-200 hover:bg-red-100 font-semibold transition-colors"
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

      {/* Controlled Event Amendment Request Modal (QA-033) */}
      <Modal
        isOpen={amendmentModalOpen}
        onClose={() => setAmendmentModalOpen(false)}
        title={`Request Amendment: ${amendmentEvent?.title || ''}`}
        size="lg"
      >
        <form onSubmit={handleSubmitAmendment} className="space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900">
            The currently published event remains live for students until an administrator reviews and approves these proposed changes.
          </div>

          {amendmentError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-academic-error font-semibold">
              {amendmentError}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Event Title *</label>
            <input
              type="text"
              required
              value={amendmentForm.title}
              onChange={(e) => setAmendmentForm((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description *</label>
            <textarea
              rows={3}
              required
              minLength={30}
              value={amendmentForm.description}
              onChange={(e) => setAmendmentForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Venue *</label>
              <select
                required
                value={amendmentForm.venueRef}
                onChange={(e) => setAmendmentForm((prev) => ({ ...prev, venueRef: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select Venue</option>
                {venues.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name} (Cap: {v.capacity})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Max Capacity * (Min: {amendmentEvent?.registeredCount || 1})
              </label>
              <input
                type="number"
                required
                min={Math.max(1, amendmentEvent?.registeredCount || 1)}
                value={amendmentForm.maxCapacity}
                onChange={(e) => setAmendmentForm((prev) => ({ ...prev, maxCapacity: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="space-y-3">
            <DateTimePicker
              label="Start Date & Time"
              required
              value={amendmentForm.startDate}
              onChange={(val) => setAmendmentForm((prev) => ({ ...prev, startDate: val }))}
            />
            <DateTimePicker
              label="End Date & Time"
              required
              min={amendmentForm.startDate}
              value={amendmentForm.endDate}
              onChange={(val) => setAmendmentForm((prev) => ({ ...prev, endDate: val }))}
            />
            <DateTimePicker
              label="Registration Cutoff"
              required
              value={amendmentForm.registrationDeadline}
              onChange={(val) => setAmendmentForm((prev) => ({ ...prev, registrationDeadline: val }))}
            />
          </div>

          <EligibilityCriteriaEditor
            eligibility={amendmentForm.eligibility}
            eligibilityCriteria={amendmentForm.eligibilityCriteria}
            onEligibilityChange={(val) => setAmendmentForm((prev) => ({ ...prev, eligibility: val }))}
            onCriteriaChange={(criteria) => setAmendmentForm((prev) => ({ ...prev, eligibilityCriteria: criteria }))}
            campusConfig={campusConfig}
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setAmendmentModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-2 rounded-lg bg-academic-navy text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {actionLoading ? 'Submitting...' : 'Submit Amendment for Review'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Amendment History Modal */}
      <Modal
        isOpen={Boolean(amendmentHistoryModalEvent)}
        onClose={() => setAmendmentHistoryModalEvent(null)}
        title={`Amendment History: ${amendmentHistoryModalEvent?.title || ''}`}
      >
        {(() => {
          const FIELD_LABELS = {
            title: 'Event Title',
            description: 'Description',
            category: 'Category',
            startDate: 'Start Date & Time (IST)',
            endDate: 'End Date & Time (IST)',
            registrationDeadline: 'Registration Cutoff (IST)',
            venueRef: 'Venue',
            maxCapacity: 'Maximum Capacity',
            eligibility: 'Eligibility Summary',
            eligibilityCriteria: 'Structured Academic Eligibility',
            tags: 'Tags',
            facultyCoordinatorName: 'Faculty Coordinator',
            facultyCoordinatorPhone: 'Faculty Phone'
          };
          const formatHistoryValue = (field, val) => {
            if (val === undefined || val === null || val === '') return null;
            if (field === 'venueRef') {
              const id = String(val?._id || val);
              const matched = venues.find((v) => String(v._id) === id);
              return matched ? `${matched.name}${matched.block ? ` (${matched.block})` : ''}` : id;
            }
            if (['startDate', 'endDate', 'registrationDeadline'].includes(field)) {
              const d = new Date(val);
              return Number.isNaN(d.getTime())
                ? String(val)
                : `${d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST`;
            }
            if (field === 'eligibilityCriteria' && typeof val === 'object') {
              const parts = [];
              if (val.allowedCourses?.length) parts.push(`Programs: ${val.allowedCourses.join(', ')}`);
              if (val.allowedDepartments?.length) parts.push(`Departments: ${val.allowedDepartments.join(', ')}`);
              if (val.allowedYears?.length) parts.push(`Years: ${val.allowedYears.join(', ')}`);
              return parts.length ? parts.join(' | ') : 'Open to all';
            }
            if (Array.isArray(val)) return val.join(', ') || 'None';
            return String(val);
          };

          return (
            <div className="space-y-3 text-xs">
              {(amendmentHistoryModalEvent?.amendmentHistory || []).length === 0 ? (
                <p className="text-slate-500">
                  {amendmentHistoryModalEvent?.pendingAmendment?.status === 'REJECTED'
                    ? `Last amendment rejected: ${amendmentHistoryModalEvent.pendingAmendment.adminRemarks || 'No remarks.'}`
                    : 'No amendment history recorded.'}
                </p>
              ) : (
                [...(amendmentHistoryModalEvent.amendmentHistory || [])].reverse().map((entry, idx) => (
                  <div key={entry._id || idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={entry.status === 'APPROVED' ? 'success' : entry.status === 'REJECTED' ? 'danger' : 'warning'}>
                        {entry.status}
                      </Badge>
                      <span className="text-[11px] text-slate-500">
                        {entry.submittedAt
                          ? `${new Date(entry.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST`
                          : ''}
                      </span>
                    </div>
                    {entry.adminRemarks && (
                      <p className="text-slate-700">
                        <strong>Remarks:</strong> {entry.adminRemarks}
                      </p>
                    )}
                    {entry.proposedChanges && Object.keys(entry.proposedChanges).length > 0 && (
                      <div className="space-y-1.5">
                        {Object.entries(entry.proposedChanges).map(([field, nextVal]) => {
                          const prevFormatted = formatHistoryValue(field, entry.previousValues?.[field]);
                          const nextFormatted = formatHistoryValue(field, nextVal);
                          return (
                            <div key={field} className="bg-white p-2 rounded border border-slate-200 text-[11px]">
                              <span className="font-bold text-slate-800 block">{FIELD_LABELS[field] || field}</span>
                              {prevFormatted !== null ? (
                                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mt-0.5">
                                  <span className="text-slate-500 line-through">{prevFormatted}</span>
                                  <span className="text-emerald-800 font-semibold">&rarr; {nextFormatted ?? '—'}</span>
                                </div>
                              ) : (
                                <div className="text-emerald-800 font-semibold mt-0.5">
                                  Proposed: {nextFormatted ?? '—'}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setAmendmentHistoryModalEvent(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
