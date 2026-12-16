import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardList, CheckCircle, Star } from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const MyRegistrationsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const rawStatus = searchParams.get('status') || 'ALL';
  const statusFilter = ['ALL', 'REGISTERED', 'ATTENDED', 'CANCELLED', 'EXPIRED'].includes(rawStatus) ? rawStatus : 'ALL';
  const setStatusFilter = (nextStatus) => {
    const next = new URLSearchParams(searchParams);
    if (!nextStatus || nextStatus === 'ALL') next.delete('status');
    else next.set('status', nextStatus);
    setSearchParams(next, { replace: true });
  };

  // Feedback Modal State (EN-008)
  const [feedbackModalEvent, setFeedbackModalEvent] = useState(null);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [submittedEventIds, setSubmittedEventIds] = useState(new Set());

  useEffect(() => {
    const fetchRegistrations = async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/registrations/my-passes?status=${statusFilter}`);
        setRegistrations(data.data || []);
      } catch (err) {
        console.error('Failed to load registrations:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchRegistrations();
  }, [statusFilter]);

  const handleOpenFeedback = (event) => {
    setFeedbackModalEvent(event);
    setRating(5);
    setHoverRating(0);
    setComment('');
    setIsAnonymous(false);
    setFeedbackSuccess('');
    setFeedbackError('');
  };

  const handleCloseFeedback = () => {
    setFeedbackModalEvent(null);
    setFeedbackSuccess('');
    setFeedbackError('');
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackModalEvent) return;

    setSubmittingFeedback(true);
    setFeedbackError('');
    setFeedbackSuccess('');

    try {
      await api.post(`/feedback/events/${feedbackModalEvent._id}`, {
        rating,
        comment,
        isAnonymous
      });
      setFeedbackSuccess('Thank you for rating this campus event!');
      setSubmittedEventIds((prev) => new Set([...prev, feedbackModalEvent._id]));
      setTimeout(() => {
        handleCloseFeedback();
      }, 1500);
    } catch (err) {
      setFeedbackError(err.response?.data?.message || 'Failed to submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            My Registration History
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Complete record of your past and upcoming campus event registrations.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex space-x-1.5 text-xs">
          {['ALL', 'REGISTERED', 'ATTENDED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-academic-navy text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 animate-pulse space-y-4">
          <div className="h-6 bg-slate-200 rounded w-1/4"></div>
          <div className="h-10 bg-slate-100 rounded w-full"></div>
          <div className="h-10 bg-slate-100 rounded w-full"></div>
        </div>
      ) : registrations.length > 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="px-5 py-3">Ticket ID</th>
                  <th className="px-5 py-3">Event Title</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Venue</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {registrations.map((r) => {
                  const eventObj = r.eventId;
                  const effStatus = r.effectiveStatus || r.status;
                  const isAttended = effStatus === 'ATTENDED';
                  const isExpired = effStatus === 'EXPIRED' || Boolean(r.isExpired);
                  const isEventCompleted =
                    eventObj &&
                    (eventObj.status === 'COMPLETED' ||
                      (['APPROVED', 'ONGOING'].includes(eventObj.status) &&
                        eventObj.endDate &&
                        new Date() >= new Date(eventObj.endDate)));
                  const alreadyReviewed = Boolean(
                    r.hasSubmittedFeedback || (eventObj && submittedEventIds.has(eventObj._id))
                  );

                  return (
                    <tr key={r._id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3.5 font-mono font-bold text-slate-900">{r.ticketNumber}</td>
                      <td className="px-5 py-3.5 font-semibold text-slate-900">{eventObj?.title || 'Unknown Event'}</td>
                      <td className="px-5 py-3.5">
                        {new Date(eventObj?.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </td>
                      <td className="px-5 py-3.5">{eventObj?.venueRef?.name || 'Campus Venue'}</td>
                      <td className="px-5 py-3.5">
                        {isAttended ? (
                          <Badge variant="success">Attended</Badge>
                        ) : effStatus === 'CANCELLED' ? (
                          <Badge variant="danger">Cancelled</Badge>
                        ) : isExpired ? (
                          <Badge variant="default">Expired</Badge>
                        ) : (
                          <Badge variant="warning">Registered</Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        {/* Feedback button only for ATTENDED & COMPLETED events (EN-008, GC-014) */}
                        {isAttended && eventObj && isEventCompleted && (
                          alreadyReviewed ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>
                                Reviewed{r.existingFeedback?.rating ? ` (${r.existingFeedback.rating}/5)` : ''}
                              </span>
                            </span>
                          ) : (
                            <button
                              onClick={() => handleOpenFeedback(eventObj)}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 font-semibold text-[11px] transition-colors"
                            >
                              <Star className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                              <span>Give Feedback</span>
                            </button>
                          )
                        )}
                        <Link
                          to="/student/tickets"
                          className="text-academic-blue font-semibold hover:underline inline-block py-1"
                        >
                          View Ticket
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="No registrations found"
          description="You don't have any event records matching this filter."
        />
      )}

      {/* Give Feedback Modal (EN-008) */}
      <Modal
        isOpen={!!feedbackModalEvent}
        onClose={handleCloseFeedback}
        title={`Give Feedback — ${feedbackModalEvent?.title || 'Event'}`}
      >
        <form onSubmit={handleSubmitFeedback} className="space-y-4 text-xs">
          {feedbackSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg font-medium">
              {feedbackSuccess}
            </div>
          )}

          {feedbackError && (
            <div className="p-3 bg-red-50 border border-red-200 text-academic-error rounded-lg">
              {feedbackError}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-2">Overall Experience Rating *</label>
            <div className="flex items-center space-x-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="p-1 rounded hover:scale-110 transition-transform"
                >
                  <Star
                    className={`w-7 h-7 ${
                      star <= (hoverRating || rating)
                        ? 'text-amber-500 fill-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="font-bold text-slate-700 ml-2 text-sm">{hoverRating || rating} / 5</span>
            </div>
          </div>

          <div>
            <label htmlFor="feedbackComment" className="block font-semibold text-slate-700 mb-1">
              Your Review & Suggestions (Optional, max 500 chars)
            </label>
            <textarea
              id="feedbackComment"
              rows={4}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="What did you like about this event? What could organizers improve?"
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-academic-blue"
            />
          </div>

          <div className="flex items-center space-x-2 pt-1">
            <input
              id="feedbackAnonymous"
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="rounded border-slate-300 text-academic-navy focus:ring-academic-blue"
            />
            <label htmlFor="feedbackAnonymous" className="text-slate-600 font-medium">
              Submit review anonymously (your name will not be shown to organizers)
            </label>
          </div>

          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={handleCloseFeedback} disabled={submittingFeedback}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={submittingFeedback}>
              Submit Feedback
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
