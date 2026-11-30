import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Award,
  Phone,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  Share2,
  ArrowLeft,
  Star
} from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Modal } from '../../components/common/Modal.jsx';

export const EventDetailPage = () => {
  const { id } = useParams();
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedbackData, setFeedbackData] = useState({ averageRating: 0, totalReviews: 0, reviews: [] });

  // Registration modal state
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registrationSuccess, setRegistrationSuccess] = useState(null);
  const [registerError, setRegisterError] = useState('');

  // Feedback submission state
  const [userRating, setUserRating] = useState(5);
  const [userComment, setUserComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState('');

  useEffect(() => {
    const fetchEvent = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(`/events/${id}`);
        setEvent(data.data);

        // Fetch feedback
        try {
          const fbRes = await api.get(`/feedback/events/${data.data._id}`);
          setFeedbackData(fbRes.data.data);
        } catch (e) {
          // Non-critical if feedback not yet created
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Event could not be found.');
      } finally {
        setLoading(false);
      }
    };

    fetchEvent();
  }, [id]);

  const handleRegister = async () => {
    setRegistering(true);
    setRegisterError('');
    try {
      const { data } = await api.post(`/registrations/events/${event._id}`);
      setRegistrationSuccess(data.data?.registration);
      // Update seat count locally
      setEvent((prev) => ({ ...prev, registeredCount: (prev.registeredCount || 0) + 1 }));
    } catch (err) {
      setRegisterError(err.response?.data?.message || 'Failed to complete registration.');
    } finally {
      setRegistering(false);
    }
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    setFeedbackSuccess('');
    try {
      await api.post(`/feedback/events/${event._id}`, {
        rating: userRating,
        comment: userComment
      });
      setFeedbackSuccess('Thank you for submitting your feedback!');
      setUserComment('');
      // Refresh feedback
      const fbRes = await api.get(`/feedback/events/${event._id}`);
      setFeedbackData(fbRes.data.data);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 py-12 flex justify-center items-center">
        <div className="w-8 h-8 border-4 border-academic-navy border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="min-h-screen bg-slate-50 py-16 px-4">
        <div className="max-w-md mx-auto text-center bg-white p-8 rounded-xl border border-slate-200 shadow-sm">
          <AlertCircle className="w-10 h-10 text-academic-error mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900 mb-1">Event Unavailable</h2>
          <p className="text-xs text-slate-600 mb-6">{error || 'The requested event is not available.'}</p>
          <Link to="/events" className="px-4 py-2 bg-academic-navy text-white text-xs font-semibold rounded-lg">
            Back to Directory
          </Link>
        </div>
      </div>
    );
  }

  const startDate = new Date(event.startDate);
  const endDate = new Date(event.endDate);
  const deadline = new Date(event.registrationDeadline);
  const now = new Date();

  const isPastDeadline = now > deadline;
  const isEventOver = now > endDate;
  const seatsLeft = Math.max(0, (event.maxCapacity || 0) - (event.registeredCount || 0));

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back Link */}
        <Link
          to="/events"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-academic-blue mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Events</span>
        </Link>

        {/* Hero Card */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm mb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
            {/* Banner Image */}
            <div className="lg:col-span-7 relative h-72 sm:h-96 bg-slate-100">
              <img
                src={event.bannerUrl || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80'}
                alt={event.title}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.src = 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80';
                }}
              />
              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <Badge variant="navy">{event.category}</Badge>
                <Badge variant="primary">{event.department}</Badge>
              </div>
            </div>

            {/* Quick Registration Meta Box */}
            <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between bg-white border-t lg:border-t-0 lg:border-l border-slate-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-3">
                  {event.title}
                </h1>

                <div className="space-y-3 text-xs text-slate-600 mb-6">
                  <div className="flex items-start space-x-2.5">
                    <Calendar className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-800 block">Date & Time</span>
                      <span>
                        {startDate.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                        {' '}• {startDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start space-x-2.5">
                    <MapPin className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-800 block">Venue</span>
                      <span>{event.venueRef?.name} ({event.venueRef?.block})</span>
                    </div>
                  </div>

                  <div className="flex items-start space-x-2.5">
                    <Users className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-800 block">Registration Status</span>
                      <span>{event.registeredCount || 0} registered • {seatsLeft} of {event.maxCapacity} seats available</span>
                    </div>
                  </div>

                  <div className="flex items-start space-x-2.5">
                    <Clock className="w-4 h-4 text-academic-warning flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-800 block">Registration Deadline</span>
                      <span>{deadline.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })} at {deadline.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-4 border-t border-slate-100">
                {isEventOver ? (
                  <div className="p-3 bg-slate-100 text-slate-600 text-xs text-center rounded-lg font-medium">
                    This event has concluded.
                  </div>
                ) : isPastDeadline ? (
                  <div className="p-3 bg-amber-50 text-academic-warning border border-amber-200 text-xs text-center rounded-lg font-medium">
                    Registration deadline has passed.
                  </div>
                ) : seatsLeft === 0 ? (
                  <div className="p-3 bg-red-50 text-academic-error border border-red-200 text-xs text-center rounded-lg font-medium">
                    This event is fully booked.
                  </div>
                ) : !isAuthenticated ? (
                  <Link
                    to="/login"
                    className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs shadow-sm transition-colors text-center"
                  >
                    Sign In to Register
                  </Link>
                ) : (
                  <Button
                    variant="primary"
                    onClick={() => {
                      setRegistrationSuccess(null);
                      setRegisterError('');
                      setRegisterModalOpen(true);
                    }}
                    className="w-full py-2.5"
                  >
                    Register for Event
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Description & Organizer Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-12">
          {/* Main Content Area */}
          <div className="lg:col-span-8 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 mb-4">
                About this Event
              </h2>
              <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {event.description}
              </div>
            </div>

            {/* Eligibility & Guidelines */}
            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Eligibility Criteria</h3>
              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                {event.eligibility || 'Open to all enrolled college students with valid student credentials.'}
              </p>
            </div>

            {/* Tags */}
            {event.tags && event.tags.length > 0 && (
              <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-1.5 items-center">
                <span className="text-xs font-semibold text-slate-500 mr-2">Tags:</span>
                {event.tags.map((tag) => (
                  <span key={tag} className="text-xs px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Attendee Reviews & Feedback */}
            <div className="pt-6 border-t border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Attendee Reviews ({feedbackData.totalReviews})
                </h3>
                {feedbackData.totalReviews > 0 && (
                  <div className="flex items-center space-x-1 text-xs text-slate-700 font-bold">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                    <span>{feedbackData.averageRating} / 5.0</span>
                  </div>
                )}
              </div>

              {/* Feedback list */}
              {feedbackData.reviews && feedbackData.reviews.length > 0 ? (
                <div className="space-y-3">
                  {feedbackData.reviews.map((rev) => (
                    <div key={rev.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-800">{rev.author} ({rev.department})</span>
                        <div className="flex items-center text-amber-500">
                          {Array.from({ length: rev.rating }).map((_, i) => (
                            <Star key={i} className="w-3 h-3 fill-current" />
                          ))}
                        </div>
                      </div>
                      <p className="text-slate-600">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No feedback submitted yet for this event.</p>
              )}
            </div>
          </div>

          {/* Sidebar Info */}
          <div className="lg:col-span-4 space-y-6">
            {/* Faculty & Club Organizer Card */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 text-xs">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                Event Coordination
              </h3>

              <div>
                <span className="text-slate-500 block mb-0.5">Faculty Coordinator</span>
                <span className="font-bold text-slate-900 block">{event.facultyCoordinatorName}</span>
                <span className="text-slate-500 flex items-center space-x-1 mt-0.5">
                  <Phone className="w-3 h-3" />
                  <span>{event.facultyCoordinatorPhone}</span>
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <span className="text-slate-500 block mb-0.5">Organizing Club / Department</span>
                <span className="font-bold text-slate-900 block">{event.department}</span>
                <span className="text-slate-600 block mt-0.5">Student Lead: {event.organizerRef?.fullName}</span>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <span className="text-slate-500 block mb-0.5">Venue Specifications</span>
                <span className="font-semibold text-slate-800">{event.venueRef?.name}</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {event.venueRef?.amenities?.map((a) => (
                    <span key={a} className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Registration Confirmation Modal */}
      <Modal
        isOpen={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title="Confirm Event Registration"
      >
        {registrationSuccess ? (
          <div className="text-center py-4 space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">Registration Confirmed!</h4>
              <p className="text-xs text-slate-600 mt-1">
                Your ticket has been booked. You can view your digital pass with your scannable QR code in your dashboard.
              </p>
              <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs font-mono font-bold text-academic-navy">
                Ticket No: {registrationSuccess.ticketNumber}
              </div>
            </div>

            <div className="pt-2 flex justify-center space-x-3">
              <Link
                to="/student/tickets"
                className="px-4 py-2 bg-academic-navy text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
              >
                View My Tickets
              </Link>
              <button
                onClick={() => setRegisterModalOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs text-slate-600">
            {registerError && (
              <div className="p-3 bg-red-50 text-academic-error border border-red-200 rounded-lg">
                {registerError}
              </div>
            )}

            <p>
              You are registering for <strong className="text-slate-900">{event.title}</strong> scheduled on{' '}
              {startDate.toLocaleDateString('en-IN')}.
            </p>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
              <div><strong>Name:</strong> {user?.fullName}</div>
              <div><strong>Email:</strong> {user?.email}</div>
              <div><strong>Roll No:</strong> {user?.universityRollNo || 'N/A'}</div>
            </div>

            <p className="text-[11px] text-slate-500">
              By confirming, you agree to adhere to campus event guidelines and present your digital pass at the venue entrance.
            </p>

            <div className="pt-3 flex justify-end space-x-2">
              <button
                onClick={() => setRegisterModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <Button
                variant="primary"
                onClick={handleRegister}
                loading={registering}
              >
                Confirm Registration
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
