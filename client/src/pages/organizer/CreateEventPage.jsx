import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Calendar, AlertCircle, CheckCircle2, MapPin } from 'lucide-react';
import api from '../../services/api.js';
import { Button } from '../../components/common/Button.jsx';

export const CreateEventPage = () => {
  const navigate = useNavigate();
  const [venues, setVenues] = useState([]);
  const [loadingVenues, setLoadingVenues] = useState(true);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'Technical',
    department: 'CSE',
    venueId: '',
    bannerUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    maxCapacity: 100,
    tags: 'Hackathon, Coding, AI',
    eligibility: 'Open to all enrolled KIET students',
    facultyCoordinatorName: '',
    facultyCoordinatorPhone: '',
    isDraft: false
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [venueConflict, setVenueConflict] = useState(null);

  useEffect(() => {
    const fetchVenues = async () => {
      try {
        const { data } = await api.get('/venues');
        setVenues(data.data || []);
        if (data.data?.length > 0) {
          setFormData((prev) => ({ ...prev, venueId: data.data[0]._id }));
        }
      } catch (err) {
        console.error('Failed to load venues:', err);
      } finally {
        setLoadingVenues(false);
      }
    };

    fetchVenues();
  }, []);

  // Interval Overlap Check whenever Venue or Dates change
  useEffect(() => {
    const checkConflict = async () => {
      if (!formData.venueId || !formData.startDate || !formData.endDate) {
        setVenueConflict(null);
        return;
      }

      if (new Date(formData.endDate) <= new Date(formData.startDate)) {
        return;
      }

      try {
        const { data } = await api.get(
          `/venues/${formData.venueId}/availability?startDate=${formData.startDate}&endDate=${formData.endDate}`
        );
        if (!data.data?.isAvailable) {
          setVenueConflict(data.data.conflictingEvent);
        } else {
          setVenueConflict(null);
        }
      } catch (err) {
        // Non-blocking
      }
    };

    const debounceTimer = setTimeout(checkConflict, 400);
    return () => clearTimeout(debounceTimer);
  }, [formData.venueId, formData.startDate, formData.endDate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (isDraftMode = false) => {
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        tags: formData.tags.split(',').map((t) => t.trim()).filter(Boolean),
        isDraft: isDraftMode
      };

      await api.post('/events', payload);
      navigate('/organizer/events');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Create Event Proposal</h1>
        <p className="text-xs text-slate-500 mt-1">
          Submit a new campus activity proposal for administrative review or save as draft.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-academic-error text-xs flex items-start space-x-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {venueConflict && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-academic-warning text-xs flex items-start space-x-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <strong>Venue Scheduling Collision Alert:</strong> This venue is already booked for "
            {venueConflict.title}" between{' '}
            {new Date(venueConflict.startDate).toLocaleTimeString()} and{' '}
            {new Date(venueConflict.endDate).toLocaleTimeString()}. Please select another time slot or hall.
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); handleSubmit(false); }} className="space-y-6 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm text-xs">
        {/* Section 1: Event Identity */}
        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 mb-4">
            1. Basic Information
          </h2>

          <div className="space-y-3.5">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Event Title *</label>
              <input
                type="text"
                name="title"
                required
                value={formData.title}
                onChange={handleChange}
                placeholder="e.g. InnoHacks 2026: Annual 24h Hackathon"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Category *</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  {['Technical', 'Hackathon', 'Cultural', 'Sports', 'Workshop', 'Seminar'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Department / Society *</label>
                <select
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  {['CSE', 'CS', 'IT', 'CSIT', 'ECE', 'EN', 'ME', 'CE', 'Pharmacy', 'MCA', 'MBA'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Detailed Description *</label>
              <textarea
                name="description"
                required
                rows={4}
                value={formData.description}
                onChange={handleChange}
                placeholder="Outline the agenda, prerequisites, team requirements, and guest speakers..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Poster Image URL</label>
              <input
                type="url"
                name="bannerUrl"
                value={formData.bannerUrl}
                onChange={handleChange}
                placeholder="https://images.unsplash.com/..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Scheduling & Venue */}
        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 mb-4">
            2. Campus Venue & Schedule
          </h2>

          <div className="space-y-3.5">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Campus Venue *</label>
              <select
                name="venueId"
                value={formData.venueId}
                onChange={handleChange}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
              >
                {venues.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name} ({v.block}) — Capacity: {v.capacity}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Start Date & Time *</label>
                <input
                  type="datetime-local"
                  name="startDate"
                  required
                  value={formData.startDate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">End Date & Time *</label>
                <input
                  type="datetime-local"
                  name="endDate"
                  required
                  value={formData.endDate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Registration Cutoff Deadline *</label>
                <input
                  type="datetime-local"
                  name="registrationDeadline"
                  required
                  value={formData.registrationDeadline}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Max Participant Capacity *</label>
                <input
                  type="number"
                  name="maxCapacity"
                  required
                  min={1}
                  value={formData.maxCapacity}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Faculty Coordination */}
        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 mb-4">
            3. Faculty Coordination & Criteria
          </h2>

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Faculty Coordinator Name *</label>
                <input
                  type="text"
                  name="facultyCoordinatorName"
                  required
                  value={formData.facultyCoordinatorName}
                  onChange={handleChange}
                  placeholder="e.g. Dr. Arun Sharma"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Faculty Contact Phone *</label>
                <input
                  type="tel"
                  name="facultyCoordinatorPhone"
                  required
                  value={formData.facultyCoordinatorPhone}
                  onChange={handleChange}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Eligibility Criteria</label>
              <input
                type="text"
                name="eligibility"
                value={formData.eligibility}
                onChange={handleChange}
                placeholder="e.g. Open to all students, or restricted to B.Tech 3rd/4th year"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Search Tags (Comma separated)</label>
              <input
                type="text"
                name="tags"
                value={formData.tags}
                onChange={handleChange}
                placeholder="Hackathon, WebDev, Competitive Coding"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row justify-end items-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit(true)}
            className="w-full sm:w-auto px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
          >
            Save as Draft
          </button>

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            className="w-full sm:w-auto"
          >
            Submit Proposal for Approval
          </Button>
        </div>
      </form>
    </div>
  );
};
